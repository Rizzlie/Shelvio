import type { ItemType } from '@shelvio/shared/contracts';
import { sql } from 'drizzle-orm';
import { type AnyPgColumn, check, foreignKey, uuid } from 'drizzle-orm/pg-core';
import { textEnum } from '../../columns';
import { items } from './items';

/* What every details table shares: its key, tied to its item and the item's type. */

/**
 * The details-table key: the item's id plus its type, fixed to `type` by a CHECK, so the
 * composite foreign key guarantees the details match the item's type (ADR-0002).
 */
export const detailsKey = <const T extends ItemType>(type: T) => ({
  itemId: uuid().primaryKey(),
  itemType: textEnum([type]).notNull().default(type),
});

export const detailsOf = (
  name: string,
  type: ItemType,
  t: { itemId: AnyPgColumn; itemType: AnyPgColumn },
) => [
  check(`${name}_item_type_check`, sql`${t.itemType} = ${sql.raw(`'${type}'`)}`),
  foreignKey({
    name: `${name}_item_fk`,
    columns: [t.itemId, t.itemType],
    foreignColumns: [items.id, items.itemType],
  }).onDelete('cascade'),
];
