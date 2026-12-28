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
For anonymous dossier reads on that review build, also set
`VITE_DOSSIER_PUBLIC_READ_BASE_URL=/calyx-dossier-public`. Leave both settings
unset in production. On the isolated review host, verify these rewrites in order.

| Source | Destination |
| --- | --- |
| /calyx-atlas-public/* | https://orchid-calyx-backend.onrender.com/atlas/public/* |
| `/calyx-dossier-public/species/:id/dossier` | `https://orchid-calyx-backend.onrender.com/api/platform/species/:id/dossier` |
| `/calyx-dossier-public/federation/resolve-species` | `https://orchid-calyx-backend.onrender.com/api/platform/federation/resolve-species` |
| /* | /index.html |

Keep any more-specific site routes before the catch-all. Keep production settings
unchanged. Never forward authenticated traffic through the public Atlas rewrite.
Preserve the resolver query string. Limit the dossier rewrite to a single path
segment and the resolver to the exact endpoint. Keep both anonymous and GET-only.
Never proxy the entire platform, chat, owner session or evidence manifest.
Verify that a selected Vanilla planifolia row with taxonomy ID 773 opens that
dossier, a name-only ambiguous result still offers choices, and Phalaenopsis
amabilis resolves to 7915. Check JSON and matching identity, since a missing
rewrite can return HTML with status 200. Local proof does not change Render.

```sh
REVIEW_URL=https://orchid-visitor-journey-review.onrender.com npm run verify:review-atlas
```

Require JSON for the feed and HTML for deep links. Check a fresh browser reload,
a missing species, generalized locations and an unavailable upstream source.
On desktop, tablet and phone follow a rights-cleared photograph from / through
Calyx to an openable supporting record. Record the URL, build SHA, date, source,
reviewer and outcome without copying protected data. If the site fails, restore
its previous review build and route settings. Do not promote on local proof alone.
