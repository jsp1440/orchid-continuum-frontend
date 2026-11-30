# Lane D: Frontend: the Featured Genus to Species Dossier journey on real contracts, with honest states

Item: `lane-d-frontend-journey`. Primary repository:
`jsp1440/orchid-continuum-frontend`. Branch: `claude/lane-d-frontend-20261130`.
Authority: Brain #143 (Release-1 journeys), Brain #275, frontend `CLAUDE.md`.

## Why this lane exists
Brain #143 measures completion by journeys a visitor can finish. The public
genus-to-dossier-to-Atlas journey is PARTIAL, and backend #2546 (merged 2026-11-29)
states that its species photograph paging has no 45-second consumer and no next-window
prefetch in the interface. Seven frontend pull requests that repair parts of this
(#972, #1007, #1015, #970, #967, #962, #960) belong to the Codex Production Integrator
and wait on review; they must not be duplicated or moved.

## Deliver
1. Read the current-main implementation of the homepage Featured Genus surface, the
   genus page and the species dossier, and the seven integrator pull requests' changed
   paths. Write down, in the pull request, which files are theirs; do not edit those
   files. If the journey cannot be completed without one of them, stop that part and
   report the dependency.
2. The 45-second consumer and next-window prefetch for species photographs against the
   merged backend route from #2546, using the repository's canonical API client: nine
   tiles and a hero, advancing on a schedule the server defines, prefetching the next
   page before it is shown, pausing when the tab is hidden, honouring
   reduced-motion preferences, and never showing an image without its credit and
   licence. Lane C is publishing the selection and rotation contract and the dossier
   evidence manifest in the backend `contracts/` directory; the coordinator will send
   you the paths. Until then build against the merged route and the existing
   `featured-genus-selection/v1` shape, behind one adapter so the contract can be
   swapped in one place.
3. Tile to dossier with the right identity: the link carries the accepted-taxon
   reference the server gave; the dossier renders the accepted name and shows a
   synonym as a synonym; a refused or ambiguous identity renders an explicit,
   useful state rather than a guess or an error boundary.
4. One shared set of states used by this journey (and offered to others, not forced on
   them): loading, present, absent ("no reviewed evidence recorded"), withheld
   (for example generalised location), permission required, and service unavailable.
   Each says what the visitor can do next. No placeholder or demonstration data.
5. Evidence that it works where it must: Vitest for the logic, and Playwright runs at
   desktop, iPad and iPhone sizes for the journey against the repository's reference
   backend or its recorded contract fixtures, with screenshots attached to the pull
   request. Chromium is pre-installed in your environment; do not install another.
   Run `npm run lint` and `npm run build`.

## Do not touch
The seven integrator pull requests and their branches. Frontend #914 (stale Featured
Genus profile; read it, converge what is sound). Atlas pages (Lane B and #1007).
Anything that deploys: a merge to frontend `main` may deploy, which is one more reason
nothing here is merged by an agent.

## Done means
A visitor can go from the rotating Featured Genus surface to the correct species
dossier and see what is known, what is absent and what is withheld, at three device
sizes, in tests that run; the consumer is behind one adapter; a checker that wrote
none of it has reviewed the exact head.
