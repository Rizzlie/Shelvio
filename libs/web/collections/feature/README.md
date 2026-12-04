# web-collections-feature

`@shelvio/web/collections/feature` (`scope:web`, `type:feature`): the collection screens. Its text is in the lazy `collections` scope (`src/i18n/pl.json`).

- `CollectionsNav` (`app-collections-nav`): the sidebar's "Moje kolekcje" with "+ Nowa". `SignedInShell` puts it in the `[shellNav]` slot. "+ Nowa" opens "Nowa kolekcja" (one "Nazwa" field and "Utwórz"), and the new collection opens right away.
- `AddItemButton` (`app-add-item-button`, `fab` for the phone's floating button): the shell's "Dodaj". It opens "Dodaj pozycję" in the collection on screen. With no collection to add to, it first opens "Nowa kolekcja" and then continues to "Dodaj pozycję" with the new collection selected.
- `collectionRoutes`: mount at `collections/:collectionId` inside the signed-in shell. The router needs `withComponentInputBinding()` and `paramsInheritanceStrategy: 'always'`, because every page below receives the resolved collection as its `collection` input:
  - `''`: the temporary collection page until `mvp-browse` replaces it. It shows the name, the role chip and "Ustawienia kolekcji" ("Dodaj" is the shell's, which opens "Dodaj pozycję" in this collection). Below them is the collection's items, newest first, 50 at a time with "Pokaż więcej", each showing its type icon and opening its page. An empty collection shows "Ta kolekcja jest pusta" with "Dodaj pierwszą pozycję". That link opens "Dodaj pozycję" in this collection too.
  - `settings` → `settings/general`: "Ustawienia kolekcji", with the collection's name as the title and one route per tab. "Ogólne" has the rename form and the "Usuń kolekcję" danger block. Its confirmation dialog enables "Usuń" only after the exact name is typed. After deleting, the person lands on `/`.

Name fields follow the API's `CollectionName` contract (trimmed, 1–80 characters) through `validCollectionName`. The forms use Signal Forms.
