import type { Clock } from '@shelvio/api/clock';
import type { Candidate, LookupSource } from '@shelvio/shared/contracts';
import type { SourceAnswers, SourceOperation, SourceRequest } from './metadata-source';

/** How long an answer is kept: minutes only (ADR-0004). */
const CACHE_TTL_MS = 10 * 60_000;
/** How many answers are kept; the one used longest ago goes first. */
const CACHE_ENTRIES = 1000;

const asIs = (input: string) => input;

/**
 * How each operation's input is written in the cache's key. Codes arrive normalised by the
 * routing and source IDs are exact; a text finds the same whatever its case and spacing.
 */
const NORMALISE = {
  searchByCode: asIs,
  searchByText: (text) => text.trim().replace(/\s+/g, ' ').toLowerCase(),
  getCandidate: asIs,
  findCover: asIs,
} as const satisfies Record<SourceOperation, (input: string) => string>;

type Answer = SourceAnswers[SourceOperation];

/** Only searches answer a list. */
const isSearchAnswer = (answer: Answer): answer is SourceAnswers['searchByCode'] =>
  Array.isArray(answer);

interface Entry {
  readonly answer: Answer;
  readonly expiresAt: number;
}

/**
 * What the sources answered lately, in process memory and shared by everyone searching (map
 * ticket 22). Misses are answers too; failures and skips are not, so those are asked again.
 */
export class AnswerCache {
  /** By key, the one used longest ago first: a `Map` keeps insertion order. */
  private readonly entries = new Map<string, Entry>();

  constructor(private readonly clock: Clock) {}

  /** The kept answer to `request`, or what `ask` answers, which is then kept. */
  async remember<Operation extends SourceOperation>(
    source: LookupSource,
    { operation, input }: SourceRequest<Operation>,
    ask: () => Promise<SourceAnswers[Operation]>,
  ): Promise<SourceAnswers[Operation]> {
    const key = `${source}:${operation}:${NORMALISE[operation](input)}`;
    const kept = this.entries.get(key);
    if (kept && kept.expiresAt > this.now()) {
      this.put(key, kept);
      // The key names the operation, so the entry holds that operation's answer.
      return kept.answer as SourceAnswers[Operation];
    }
    const answer = await ask();
    this.put(key, { answer, expiresAt: this.now() + CACHE_TTL_MS });
    return answer;
  }

  /** The candidate behind `ref` as a kept search answered it, so its source isn't asked again. */
  found(ref: string): Candidate | undefined {
    for (const { answer, expiresAt } of this.entries.values()) {
      if (!isSearchAnswer(answer) || expiresAt <= this.now()) continue;
      const result = answer.find(({ candidate }) => candidate.ref === ref);
      if (result) return result.candidate;
    }
    return undefined;
  }

  /** Puts an entry last, as the one just used, and drops the first when there are too many. */
  private put(key: string, entry: Entry): void {
    this.entries.delete(key);
    this.entries.set(key, entry);
    const [oldest] = this.entries.keys();
    if (this.entries.size > CACHE_ENTRIES) this.entries.delete(oldest);
  }

  private now(): number {
    return this.clock.now().getTime();
  }
}
