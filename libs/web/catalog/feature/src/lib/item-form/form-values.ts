/** Typed text as the API takes it: trimmed, or `null` when empty. */
export const text = (value: string): string | null => value.trim() || null;

/** A typed whole number, or `null` when empty (the form's rules refuse anything else). */
export const integer = (value: string): number | null =>
  value.trim() ? Number(value.trim()) : null;

/** A select's choice, or `null` for "none" (`''`). */
export const choice = <T extends string>(value: T | ''): T | null => value || null;

/** Saved text as the form holds it: `''` for none. */
export const fromText = (value: string | null): string => value ?? '';

/** A saved number as the form holds it: typed digits, `''` for none. */
export const fromInteger = (value: number | null): string => (value === null ? '' : String(value));

/** A saved choice as a select holds it: `''` for none. */
export const fromChoice = <T extends string>(value: T | null): T | '' => value ?? '';

/** Whether a form value counts as filled in: text with something in it, a ticked box, a date. */
export const isFilled = (value: unknown): boolean =>
  typeof value === 'string' ? value.trim() !== '' : value === true || value instanceof Date;
