# web-catalog-feature

`@shelvio/web/catalog/feature` (`scope:web`, `type:feature`): the item screens. Its text is in the lazy `catalog` scope (`src/i18n/pl.json`). The router needs `withComponentInputBinding()`.

- `addItemRoutes`: mount at `add` inside the signed-in shell. This is "Dodaj pozycję" (UI brief 3.4). For now it has only the "Ręcznie" tab; Szukaj and Skanuj come with tickets 11 and 21.
  - "Do kolekcji" offers the collections the person may add to (`CollectionsStore.addTargets`). It starts on the `collection` query parameter, or on the first collection.
  - `itemType` and `ownershipStatus` start the form (Książka and Mam by default).
  - After saving, the form starts over with the same type and collection, and a snackbar "Dodano do kolekcji …" offers "Zobacz".
- `itemRoutes`: mount at `items/:itemId` inside the signed-in shell. This is the item page (UI brief 3.3). It shows the breadcrumb (one back arrow on a phone) and a placeholder picture. It shows status, consumed and priority chips, the title and subtitle, and rating stars. "Szczegóły wydania" lists only the filled fields. It also shows "Szczegóły zakupu" with "Prywatne" for owned items, the collection with the role chip, and the notes.

The item form (`ItemFormFields` over `ItemFormModel`) uses Signal Forms. `itemFormSchema` checks what the API's `CreateItem` contract would refuse, next to each field, and `toCreateItem` turns the form into the request. The sections are Podstawowe, Szczegóły (book or vinyl fields), Status i ocena, Zakup (only for Mam) and Notatki. Each section is a numbered card. The sticky index beside them numbers the sections the same way, marks the one in view, and ticks each one that has something filled in and no errors. Fields have their labels above them (UI mockups 13 and 14).

Each item type's part of the form lives in its own folder (`item-form/book/`, `item-form/vinyl/`) as an `ItemTypeForm`. It holds the type's empty model, its rules, its part of the request, and the components that draw its fields in Szczegóły (and, if needed, in Podstawowe). `ITEM_TYPE_FORMS` maps every `ItemType` to one. To add a type, add its folder, then add it to `ItemTypeModels` and `ITEM_TYPE_FORMS`. Until you do, the build fails.

Language and country are searchable by their Polish names (`CodeField` over `code-options.ts`). The names come from `Intl.DisplayNames`, except for the former countries records were pressed in (Związek Radziecki, Jugosławia, NRD, Czechosłowacja), which ICU would read as today's countries.

Label keys for the shared enums live in `labels.ts` as typed maps. `vinylFormatParts` builds a record's single format line ("1 × 12″, 33⅓ RPM, album").
