# web-about-feature

`@shelvio/web/about/feature` (`scope:web`, `type:feature`): the public "O aplikacji" page that ADR-0004 requires. It says what Shelvio is, credits the metadata sources (Biblioteka Narodowa, e-ISBN, Open Library, MusicBrainz, Cover Art Archive), shows the Discogs non-affiliation notice in Discogs' own English wording, and gives a contact address for rights holders.

- `aboutRoutes`: mount at `ABOUT_PATH` (`@shelvio/shared/contracts`), outside the `signedIn` guard, so anyone can open it. It sits outside the signed-in shell and links back to `/`. The rights holders' address is a constant in `about-page.ts` (`contact@example.com` until the real one is chosen).

The credited sources are data (`metadataSources` in `about-page.ts`), so adding one means an entry there and its name and note in the `about` scope (`src/i18n/pl.json`).

The page is tested through the app's routes (`apps/web/src/app/app.routes.spec.ts`).
