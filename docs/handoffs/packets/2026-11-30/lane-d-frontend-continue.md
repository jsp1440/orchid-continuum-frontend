# Lane D, attempt 2: close the checker's findings on the Featured Genus journey and receipt it

Item: `lane-d-frontend-journey`. Repository: `jsp1440/orchid-continuum-frontend`.
Coordinator: principal session `session_01CDbbcKthKi4MzyHE9e6iZ7`. `COMMON.md` in this
directory is part of this packet, except where this file overrides it. Backend and Brain
files it names are context; you need not attach those repositories.

## Why a second attempt
Attempt 1 (dispatch `dsp-decacf127fc32205`, worker `session_01CDbbcLNTRtNywEaogGUFMH`)
pushed `7a2876a5ece1dbd42875de8595030e33497676b8` (frontend draft #1016) at 06:18Z,
posted no receipt and was not seen again. Independent check of that head:
PASS_WITH_NOTES (113 focused tests passed, typecheck clean):
https://github.com/jsp1440/orchid-continuum-frontend/pull/1016#issuecomment-7273244093

## Branch
Create `claude/lane-d-frontend-continue-20261130` from `7a2876a5…`. Push only there;
do not push to attempt 1's branch. Open one draft pull request against `main` stating
it continues #1016, and link it from a comment on #1016. Never mark ready or merge: a
merge to frontend `main` may deploy.

## Deliver
1. MEDIUM: `SpeciesDossier.tsx` ~714 renders every non-resolved, non-ambiguous
   resolution as `unavailable`, collapsing network failure, 401/403 and "no dossier
   matches this subject". Extend `resolveDossierForSubject`'s result so these are
   distinct, map them onto the shared `JourneyState` (`permission required`,
   `unavailable`, and an identity-unconfirmed / absent state as the existing journey
   names it), and test each.
2. Correct the lint statement in the PR: `JourneyState.tsx:29,43` adds two
   `react-refresh/only-export-components` warnings. Either move the non-component
   exports or report the real count from a full `npm run lint` on main and on your head.
3. Next/Previous should restart the dwell (the timer lost `index` from its
   dependencies; iOS Safari does not focus a button on tap). Test it.
4. "Try again" on the dossier should retry the dossier resolution, not the whole page
   effect, if that can be done without a new data path; otherwise list it.
5. Validate with focused vitest, `npm run typecheck`, `npm run lint`, `npm run build`.

## Report as you go
Post the `OC-SESSION-RECEIPT` on backend #2384 (`implementation_sha` = your frontend
head) as soon as your checker passes a pushed head, and `send_message` the coordinator.
A new push needs a new receipt.
