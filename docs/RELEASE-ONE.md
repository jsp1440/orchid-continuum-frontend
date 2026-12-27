# Release 1 — The Living Scientific Network

This branch combines the recovered public homepage (#1046) with the species
journey (#1034) and direct Atlas route handling (#1047, based on #1034).
The target is a single reviewable build. Keep the input branches intact and
avoid merging the stack a second time. Coordinate changes at
[jsp1440/orchid-calyx-backend#1823](https://github.com/jsp1440/orchid-calyx-backend/issues/1823).

## Reproduce the local visitor path

Run npm ci, npm test, npm run typecheck, npm run lint and
npm run validate:deployment. With Playwright Chromium installed, run

```sh
npm run test:e2e -- canonical-continuum-journey canonical-homepage-recovery \
  featured-genus-atlas-calyx-species-journey vanilla-albida-atlas-direct-url \
  featured-genus-navigation homepage-blueprint-preview
```

The browser suite builds a local production bundle. The iPad journey starts
on / and follows the opening link. A synonym must resolve to the accepted
species in the dossier and stay consistent in Atlas and Calyx. It must remain
clear that a cited pollination record has not been scientifically reviewed.
These fixture results cannot certify a production source, permission, or API.

## Review host checklist

The older visitor review host returned HTML at / but HTTP 404 for both
/atlas/Vanilla%20albida and /calyx-atlas-public/occurrences?genus=Vanilla&limit=1.
Record the previous commit and route configuration before any approved staging change.
Verify the selected candidate SHA against Render. Follow .env.example for a
review-only build with VITE_ATLAS_PUBLIC_READ_BASE_URL=/calyx-atlas-public.
For the existing review static site verify these Render rewrites in order.

| Source | Destination |
| --- | --- |
| /calyx-atlas-public/* | https://orchid-calyx-backend.onrender.com/atlas/public/* |
| /* | /index.html |

Keep any more-specific site routes before the catch-all. Keep production settings
unchanged. Never forward authenticated traffic through the public Atlas rewrite.
The review setting applies only to public Atlas reads.

```sh
REVIEW_URL=https://orchid-visitor-journey-review.onrender.com npm run verify:review-atlas
```

Require JSON for the feed and HTML for deep links. Check a fresh browser reload,
a missing species, generalized locations and an unavailable upstream source.
On desktop, tablet and phone follow a rights-cleared photograph from / through
Calyx to an openable supporting record. Record the URL, build SHA, date, source,
reviewer and outcome without copying protected data. If the site fails, restore
its previous review build and route settings. Do not promote on local proof alone.

## Photographs, dossier and graph on the review host

Measured on 27 December 2026 at `982cf644`: Calyx answered the dossier and name
resolver reads, but sent no `Access-Control-Allow-Origin` for the review origin,
so the browser discarded them and the page said "Unavailable". The homepage
photographs and genus graph failed the same way. The Calyx allowlist grants
credentials and is shared with Mission Control, so the review host is not added
to it. Instead, build the review site with
`VITE_CALYX_PUBLIC_READ_BASE=/calyx-public` and add exactly these rewrites above
`/*`. Do not replace them with a wildcard: that would proxy private routes.

| Source | Destination |
| --- | --- |
| /calyx-public/api/media/genus/:genus | https://orchid-calyx-backend.onrender.com/api/media/genus/:genus |
| /calyx-public/api/media/genus/:genus/species-page | https://orchid-calyx-backend.onrender.com/api/media/genus/:genus/species-page |
| /calyx-public/api/platform/homepage/genus/:genus/species-exhibit | https://orchid-calyx-backend.onrender.com/api/platform/homepage/genus/:genus/species-exhibit |
| /calyx-public/api/platform/federation/resolve-species | https://orchid-calyx-backend.onrender.com/api/platform/federation/resolve-species |
| /calyx-public/api/platform/species/:id/dossier | https://orchid-calyx-backend.onrender.com/api/platform/species/:id/dossier |
| /calyx-public/api/platform/species/:id/evidence-manifest | https://orchid-calyx-backend.onrender.com/api/platform/species/:id/evidence-manifest |
| /calyx-public/api/platform/species/:id/checklist-statements | https://orchid-calyx-backend.onrender.com/api/platform/species/:id/checklist-statements |
| /calyx-public/api/knowledge-graph/genus/:genus | https://orchid-calyx-backend.onrender.com/api/knowledge-graph/genus/:genus |
| /calyx-public/api/knowledge-graph/node/:id | https://orchid-calyx-backend.onrender.com/api/knowledge-graph/node/:id |
| /calyx-public/api/knowledge-graph/taxon/:id/images | https://orchid-calyx-backend.onrender.com/api/knowledge-graph/taxon/:id/images |

```sh
REVIEW_URL=https://orchid-visitor-journey-review.onrender.com npm run verify:review-public-reads
```

Asking Calyx a question needs a signed-in session on an allowed origin, so the
review host shows the Calyx page and its evidence but cannot return an answer.
