# web-shell

`@shelvio/web/shell` (`scope:web`, `type:shell`): the signed-in app shell (UI brief "App shell"). It composes features, so it may depend on `feature`, `data-access`, `ui` and `util` libraries. Its text is in the shared scope (`shared.shell.*`).

- `SignedInShell` (`app-signed-in-shell`): the layout route for every signed-in page. Mount it behind the `signedIn` guard with the signed-in pages as its children; each child renders as the shell's content. It puts the theme switch (`ThemeModeStore`), the account row (avatar or initials, name, email and the "Wyloguj" icon, `CurrentUserStore.signOut()`) and the "O aplikacji" link at the bottom of the sidebar.

Inside, `ShellLayout` (`app-shell-layout`) is the frame: a 260 px sidebar beside the content on a desktop, a drawer behind "Otwórz menu" below 768 px (closed again on every navigation), and a sticky top bar. No bottom navigation bar, no profile page, no language picker.

## Slots for later specs

Fill them in `SignedInShell`'s template by putting an element with the slot's attribute inside `<app-shell-layout>`:

| Slot             | Where                       | Filled by                                                                                                                                                        |
| ---------------- | --------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `[shellNav]`     | sidebar, under the wordmark | `mvp-browse` ("Wszystko", "Lista życzeń"), `mvp-catalog` ("Moje kolekcje" + "Nowa": `CollectionsNav`, filled), `mvp-sharing` ("Udostępnione mi" with role chips) |
| `[shellAccount]` | sidebar bottom              | this library (theme switch, account row, "O aplikacji" link)                                                                                                     |
| `[shellSearch]`  | top bar; own row on a phone | `mvp-browse` ("Szukaj po tytule, twórcy, ISBN…")                                                                                                                 |
| `[shellAdd]`     | top bar, desktop only       | `mvp-catalog` ("Dodaj": `AddItemButton`, filled)                                                                                                                 |
| `[shellFab]`     | bottom right, phone only    | `mvp-catalog` (the "Dodaj" FAB: `AddItemButton fab`, filled)                                                                                                     |

A link in `[shellNav]` needs no code to close the phone drawer: every navigation closes it.
