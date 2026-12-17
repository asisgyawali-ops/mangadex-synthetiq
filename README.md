# MangaDex for Synthetiq Books

A community source adapter for Synthetiq Books Module Contract 1 / Repository Schema 1.
It searches MangaDex's public API and exposes **safe-rated English manga only** (`contentRating[]=safe`).

## Features

- Search, popular and recently updated discovery feeds
- Manga metadata, cover thumbnails, author/artist and tags
- English chapter listings with scanlation-group names in chapter labels
- Ordered chapter page-image URLs from MangaDex@Home
- Stable MangaDex UUIDs for manga and chapter IDs

## Important policy and content notes

- MangaDex's API acceptable-use policy requires credit to MangaDex and, when chapter reading is offered, scanlation groups; it prohibits ads and paid services on apps/sites using its API.
- The module includes group names in chapter labels when the API supplies them. A missing group name is explicitly identified as unlisted.
- MangaDex group removal requests must be honored. The module has a `REMOVED_GROUP_IDS` list in `modules/mangadex/index.js`; maintainers must add the requesting group's MangaDex UUID and publish an updated version. This is a manual maintenance requirement, not an automatic monitoring service.
- `safe` is MangaDex's content-rating classification, not a guarantee that every page is suitable for every age or jurisdiction. Review the source's current policies and local requirements before distribution.
- MangaDex content remains subject to its own rights holders and provider terms. This adapter does not grant redistribution rights.
- No login, account access, scraping, challenge bypass, DRM circumvention, or credentials are used.

## Install

Host the loose repository files in a public GitHub repository you control. In Synthetiq Books, add the repository URL under Source Links / Manage Repositories, then install the module under Sources → Extensions. The repository URL should resolve to `index.json` (or use the direct raw `index.json` URL).

## Validation status

The authoring package includes a local fixture test. Run:

```sh
node --check modules/mangadex/index.js
node tests/test-module.js
```

The Synthetiq native validator and actual iOS/Android runtime are not included in this package. A successful local test does not certify native installation, live API access, image decoding, or playback. The `fetchv2` bridge response shape and allowed-host policy should be confirmed on the target Books build before publication.

## Attribution

MangaDex: https://mangadex.org/
MangaDex API documentation: https://api.mangadex.org/docs/
This is an independent community adapter and is not affiliated with MangaDex or Synthetiq.
