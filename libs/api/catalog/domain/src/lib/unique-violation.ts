/** The Postgres error behind a failed Drizzle query, if any. */
const pgCause = (error: unknown) =>
  (error as Error | undefined)?.cause as { code?: string; constraint?: string } | undefined;

/** Whether `error` is Postgres refusing a duplicate in the unique index `constraint`. */
export const violates = (error: unknown, constraint: string): boolean => {
  const cause = pgCause(error);
  return cause?.code === '23505' && cause.constraint === constraint;
};

/** Whether `error` is Postgres refusing a row whose foreign key `constraint` points at nothing. */
export const refersToMissing = (error: unknown, constraint: string): boolean => {
  const cause = pgCause(error);
  return cause?.code === '23503' && cause.constraint === constraint;
};
