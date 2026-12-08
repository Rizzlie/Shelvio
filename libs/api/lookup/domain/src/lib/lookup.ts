import { NotFound } from '@shelvio/api/errors';
import {
  type Candidate,
  type CandidateSearch,
  parseCandidateRef,
  type SearchCandidates,
  type SourceStatus,
} from '@shelvio/shared/contracts';
import type { MetadataSources, SourceResult } from './metadata-source';
import { type PlanStep, planSearch } from './routing';

export interface LookupDependencies {
  /** One adapter per source: the real ones, or the fakes (`LOOKUP_SOURCES`). */
  sources: MetadataSources;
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
 * may search. Candidates are prefills only (ADR-0004): nothing here is stored.
 */
export class Lookup {
  constructor(private readonly deps: LookupDependencies) {}

  /**
   * Summary candidates for a code or a text, routed as `planSearch` says, with what each source
   * asked answered. A source that throws is `failed` and the search carries on without it; a
   * book code that isn't an ISBN is `lookup.invalidIsbn`.
   */
  async searchCandidates(input: SearchCandidates): Promise<CandidateSearch> {
    const plan = planSearch(input);
    if (plan.mode === 'parallel') {
      const outcomes = await Promise.all(plan.steps.map((step) => this.run(step)));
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
      const { status, results } = await this.run(step);
      sources.push({ source: step.source, status });
      if (status === 'hit') return { candidates: candidatesOf(results), sources };
    }
    return { candidates: [], sources };
  }

  /**
   * The full candidate behind a reference; `NotFound` for a reference that isn't one or a record
   * its source doesn't have. A source that fails throws its error.
   */
  async getCandidate(ref: string): Promise<Candidate> {
    const parsed = parseCandidateRef(ref);
    if (!parsed) throw notFound();
    const candidate = await this.deps.sources[parsed.source].getCandidate(parsed.sourceId);
    if (!candidate) throw notFound();
    return candidate;
  }

  /** Asks one source; its records as the step keeps them, or `failed` when it throws. */
  private async run({ source, ask, keep }: PlanStep): Promise<StepOutcome> {
    try {
      const results = keep(await ask(this.deps.sources[source]));
      return { status: results.length ? 'hit' : 'miss', results };
    } catch {
      return { status: 'failed', results: [] };
    }
  }
}

const candidatesOf = (results: readonly SourceResult[]): Candidate[] =>
  results.map(({ candidate }) => candidate);
