# web-shared-ui

`@shelvio/web/shared/ui` (`scope:web`, `type:ui`): presentational components shared across features. They take data through inputs and report actions through outputs. They never inject stores or call the API. Their own text uses shared translation keys only; feature text comes in through inputs.

- `ThemeSwitch` (`app-theme-switch`): the Jasny / Ciemny / Systemowy toggle for the sidebar. Inputs `mode`, output `modeChange`. See `@shelvio/web/shared/theme`.
- `AboutLink` (`app-about-link`): the small "O aplikacji" link to the public page (`ABOUT_PATH` in `@shelvio/shared/contracts`), under the sign-in card and in the sidebar's account area.
- `RatingStars` (`app-rating-stars`): a 1–5 rating as stars filled up to the value, with no number; screen readers hear "Ocena: 4 z 5" (`shared.rating`). Input `rating`.
- `ConfirmDialog` (`app-confirm-dialog`): a question with two answers ("Odrzucić zmiany?" – "Zostań" / "Odrzuć"). `injectConfirm()` returns `ask(data)`, which opens it and resolves `true` only when the person goes ahead; the cancel button, Escape and a click beside it all give `false`. The feature passes the text, already translated, in `ConfirmDialogData`; `destructive` colours the confirm button as an error.
- `ItemPicture` (`app-item-picture`): an item's picture in its type's fixed area (2:3 for a book, 1:1 for a record). Inputs `itemType` and `title`. For now always the placeholder: the type icon and the title, or only the icon when it is 96 px wide or less (a thumbnail); covers and photos join with tickets 09 and 15.
