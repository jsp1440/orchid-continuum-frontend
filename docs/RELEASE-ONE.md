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
