# web-collections-feature

`@shelvio/web/collections/feature` (`scope:web`, `type:feature`): the collection screens. Its text is in the lazy `collections` scope (`src/i18n/pl.json`).

- `CollectionsNav` (`app-collections-nav`): the sidebar's "Moje kolekcje" with "+ Nowa". `SignedInShell` puts it in the `[shellNav]` slot. "+ Nowa" opens "Nowa kolekcja" (one "Nazwa" field and "Utwórz"), and the new collection opens right away.
- `collectionRoutes`: mount at `collections/:collectionId` inside the signed-in shell. The router needs `withComponentInputBinding()` and `paramsInheritanceStrategy: 'always'`, because every page below receives the resolved collection as its `collection` input:
  - `''`: the temporary collection page until `mvp-browse` replaces it. It shows the name, the role chip, "Ustawienia kolekcji", "Dodaj" and the empty state "Ta kolekcja jest pusta" / "Dodaj pierwszą pozycję". Both add buttons stay disabled until "Dodaj pozycję" exists (ticket 02).
  - `settings` → `settings/general`: "Ustawienia kolekcji", with the collection's name as the title and one route per tab. "Ogólne" has the rename form and the "Usuń kolekcję" danger block. Its confirmation dialog enables "Usuń" only after the exact name is typed. After deleting, the person lands on `/`.

Name fields follow the API's `CollectionName` contract (trimmed, 1–80 characters) through `validCollectionName`. The forms use Signal Forms.
