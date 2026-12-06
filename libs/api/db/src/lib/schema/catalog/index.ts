/*
 * Catalog's tables. Only `@shelvio/api/catalog/domain` reads or writes them; other modules go
 * through its operations. Every item has a row in `items` and one in its type's details table
 * (ADR-0002); a new item type adds its details file beside `book-details.ts`.
 */
export * from './book-details';
export * from './creators';
export * from './genres';
export * from './items';
export * from './shelves';
export * from './tags';
export * from './vinyl-details';
