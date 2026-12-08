/** Whether `error` is Postgres refusing a duplicate in the unique index `constraint`. */
export const violates = (error: unknown, constraint: string): boolean => {
  const cause = (error as Error | undefined)?.cause as
    { code?: string; constraint?: string } | undefined;
  return cause?.code === '23505' && cause.constraint === constraint;
};
