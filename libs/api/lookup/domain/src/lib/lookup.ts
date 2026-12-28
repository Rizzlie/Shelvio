import type { Clock } from '@shelvio/api/clock';
import { NotFound } from '@shelvio/api/errors';
import type { Actor } from '@shelvio/api/identity/domain';
import {
  type Candidate,
  type CandidateCover,
  type CandidateSearch,
  LookupSource,
  parseCandidateRef,
  type SearchCandidates,
  type SourceStatus,
} from '@shelvio/shared/contracts';
import { AnswerCache } from './answer-cache';
import { type CoverOrigins, isAtOrigin } from './cover-origins';
import { codeOf, type CoverStep, planCover } from './cover-plan';
import { suggestGenres } from './genre-suggestions';
import type {
  MetadataSources,
  SourceAnswers,
  SourceOperation,
  SourceRequest,
  SourceResult,
} from './metadata-source';
import { type PlanStep, planSearch, type SearchPlan } from './routing';
import { SearchLimit } from './search-limit';
import { COVER_BUDGET_MS, SEARCH_BUDGET_MS } from './source-policies';
import { SourceSkipped, ThrottledSource } from './throttled-source';
import { withDeadline } from './timing';

/**
 * Where Metadata Lookup reports what the operator should know about: unmapped source genres and
 * refused cover URLs.
 */
export interface LookupLogger {
  log(message: string): void;
}

export interface LookupDependencies {
  /** One adapter per source: the real ones, or the fakes (`LOOKUP_SOURCES`). */
  sources: MetadataSources;
  /** Paces the sources, ages the cache and counts searches; tests move it. */
  clock: Clock;
  /** Per source, where its covers may be: the live ones, or the e2e fixture server. */
  coverOrigins: CoverOrigins;
  /** Where unmapped source genres and refused cover URLs go. */
  logger: LookupLogger;
}

/** What one step of a plan came back with. */
interface StepOutcome {
  readonly status: SourceStatus;
  readonly results: readonly SourceResult[];
}

const notFound = () => new NotFound('common.notFound');

/**
 * The Metadata Lookup module's domain operations (ADR-0001), HTTP-agnostic; the REST adapter
 * lives in `@shelvio/api/lookup/feature`. Lookups need no collection permission: anyone signed in
 * may search. Candidates are prefills only (ADR-0004): answers are kept in memory for minutes and
 * never stored.
 */
export class Lookup {
  private readonly sources: Readonly<Record<LookupSource, ThrottledSource>>;

  private readonly answers: AnswerCache;
  private readonly limit: SearchLimit;

  constructor(private readonly deps: LookupDependencies) {
    this.answers = new AnswerCache(deps.clock);
    this.limit = new SearchLimit(deps.clock);
    this.sources = Object.fromEntries(
      LookupSource.options.map((name) => [
        name,
        new ThrottledSource(name, deps.sources[name], deps.clock),
      ]),
    ) as Record<LookupSource, ThrottledSource>;
  }

  /**
   * Summary candidates for a code or a text, routed as `planSearch` says, with what each source
   * asked answered. A source that throws or takes too long is `failed`, one not asked (over its
   * rate, benched, or no time left) is `skipped`, and the search carries on without it. Answers
   * within `SEARCH_BUDGET_MS`. A book code that isn't an ISBN is `lookup.invalidIsbn`;
   * more than `SEARCHES_PER_PERSON` is `lookup.tooManySearches`, before any source is asked.
   */
  async searchCandidates(actor: Actor, input: SearchCandidates): Promise<CandidateSearch> {
    const plan = planSearch(input);
    this.limit.count(actor);
    return withDeadline(SEARCH_BUDGET_MS, (budget) => this.follow(plan, budget));
  }

  /**
   * The full candidate behind a reference, with the Shelvio genres its source's genres suggest;
   * `NotFound` for a reference that isn't one or a record its source doesn't have. A source that
   * fails or is skipped throws its error. Source genres no table knows are dropped and logged.
   */
  async getCandidate(ref: string): Promise<Candidate> {
    const parsed = parseCandidateRef(ref);
    if (!parsed) throw notFound();
    const record = await this.ask(parsed.source, {
      operation: 'getCandidate',
      input: parsed.sourceId,
    });
    if (!record) throw notFound();
    const { slugs, unmatched } = suggestGenres(parsed.source, record.genreHints);
    if (unmatched.length) {
      this.deps.logger.log(
        `Unmapped ${parsed.source} genres for ${ref}: ${unmatched.map((name) => JSON.stringify(name)).join(', ')}`,
      );
    }
    return { ...record.candidate, suggestedGenres: [...slugs] };
  }

  /**
   * Where the candidate's cover is, or `null`: the first of `planCover`'s sources to have one. A
   * source that fails or is skipped counts as having none, and so do all those left after
   * `COVER_BUDGET_MS`. A URL outside its source's `coverOrigins` is refused and logged. `NotFound`
   * for an unknown candidate; one no recent search found is read from its source, whose failure is
   * thrown.
   */
  async findCover(ref: string): Promise<CandidateCover> {
    const candidate = this.answers.found(ref) ?? (await this.getCandidate(ref));
    return withDeadline(COVER_BUDGET_MS, async (budget) => {
      for (const step of planCover(candidate)) {
        const cover = await this.coverAt(step, budget).catch(() => null);
        if (cover) return cover;
      }
      return null;
    });
  }

  /** One source's cover, if it has the edition and the URL is where that source's covers are. */
  private async coverAt(step: CoverStep, budget: AbortSignal): Promise<CandidateCover> {
    const { source } = step;
    const sourceId =
      'sourceId' in step ? step.sourceId : await this.recordWith(source, step.code, budget);
    if (!sourceId) return null;
    const cover = await this.ask(source, { operation: 'findCover', input: sourceId }, budget);
    if (!cover || isAtOrigin(this.deps.coverOrigins[source], cover.url)) return cover;
    this.deps.logger.log(`Refused a cover from ${source} outside its origins: ${cover.url}`);
    return null;
  }

  /** The source's first record of exactly this ISBN-13 or barcode. */
  private async recordWith(
    source: LookupSource,
    code: string,
    budget: AbortSignal,
  ): Promise<string | undefined> {
    const results = await this.ask(source, { operation: 'searchByCode', input: code }, budget);
    const match = results.find(({ candidate }) => codeOf(candidate) === code);
    return match && parseCandidateRef(match.candidate.ref)?.sourceId;
  }

  /** The source's answer: a recent one from the cache, else a fresh one, asked at its pace. */
  private ask<Operation extends SourceOperation>(
    source: LookupSource,
    request: SourceRequest<Operation>,
    budget?: AbortSignal,
  ): Promise<SourceAnswers[Operation]> {
    return this.answers.remember(source, request, () => this.sources[source].ask(request, budget));
  }

  /** Runs a plan's steps, all of them within `budget`. */
  private async follow(plan: SearchPlan, budget: AbortSignal): Promise<CandidateSearch> {
    if (plan.mode === 'parallel') {
      const outcomes = await Promise.all(plan.steps.map((step) => this.run(step, budget)));
      return {
        candidates: plan.arrange(outcomes.flatMap(({ results }) => candidatesOf(results))),
        sources: plan.steps.map(({ source }, index) => ({
          source,
          status: outcomes[index].status,
        })),
      };
    }
    const sources: CandidateSearch['sources'] = [];
    for (const step of plan.steps) {
      const { status, results } = await this.run(step, budget);
      sources.push({ source: step.source, status });
      if (status === 'hit') return { candidates: candidatesOf(results), sources };
    }
    return { candidates: [], sources };
  }

  /** Asks one source; its records as the step keeps them, or why there are none. */
  private async run(
    { source, request, keep }: PlanStep,
    budget: AbortSignal,
  ): Promise<StepOutcome> {
    try {
      const results = keep(await this.ask(source, request, budget));
      return { status: results.length ? 'hit' : 'miss', results };
    } catch (error) {
      return { status: error instanceof SourceSkipped ? 'skipped' : 'failed', results: [] };
    }
  }
}

const candidatesOf = (results: readonly SourceResult[]): Candidate[] =>
  results.map(({ candidate }) => candidate);
