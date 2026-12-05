/**
 * Turns a typed ISBN into the 13 digits Shelvio stores, or `null` when it isn't a valid ISBN.
 * Hyphens and spaces are ignored, so "978-83-08-04918-1" and "83 08 04918 4" are understood. An
 * ISBN-10 (check digit mod 11, possibly `X`) becomes its ISBN-13 with the 978 prefix; an ISBN-13
 * must start with 978 or 979 and carry a valid EAN-13 check digit. API and web app share it, so
 * the form shows the same ISBN-13 the API will store.
 */
export function normaliseIsbn(typed: string): string | null {
  const compact = typed.replace(/[\s-]/g, '').toUpperCase();
  if (/^\d{9}[\dX]$/.test(compact)) return isbn10Valid(compact) ? isbn10To13(compact) : null;
  if (!/^97[89]\d{10}$/.test(compact)) return null;
  return ean13CheckDigit(compact) === compact[12] ? compact : null;
}

/** The weighted sum 10·d1 + 9·d2 + … + 1·d10 is a multiple of 11; `X` stands for 10. */
function isbn10Valid(isbn10: string): boolean {
  const sum = [...isbn10].reduce(
    (total, char, index) => total + (char === 'X' ? 10 : Number(char)) * (10 - index),
    0,
  );
  return sum % 11 === 0;
}

const isbn10To13 = (isbn10: string): string => {
  const twelve = `978${isbn10.slice(0, 9)}`;
  return twelve + ean13CheckDigit(twelve);
};

/** The EAN-13 check digit for the first 12 digits: weights 1, 3, 1, 3, … */
function ean13CheckDigit(digits: string): string {
  const sum = [...digits.slice(0, 12)].reduce(
    (total, char, index) => total + Number(char) * (index % 2 === 0 ? 1 : 3),
    0,
  );
  return String((10 - (sum % 10)) % 10);
}
