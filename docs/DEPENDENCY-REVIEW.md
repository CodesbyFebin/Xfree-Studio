# Dependabot PR review (7 open PRs)

Reviewed on 2026-12-26 against `upgrade/ultimate-max-5` (PR #49). No Dependabot PR
was merged, closed or edited.

## Summary

| PR | Update | CI on the PR | Verdict |
| --- | --- | --- | --- |
| #41 | `actions/checkout` 4 → 7 | guard / rust / frontend pass | Safe to merge on its own |
| #42 | `actions/setup-node` 4 → 7 | pass | Safe to merge on its own |
| #43 | `@types/react` 19.3.0 → 19.3.3 | pass | Safe to merge on its own |
| #48 | `lucide-react` 0.468.0 → 1.87.0 | pass | Safe to merge on its own |
| #44 | `firebase` 12.19.0 → 13.4.0 | **frontend fails** (`npm ci` ERESOLVE) | Merge only together with #45 |
| #45 | `@firebase/rules-unit-testing` 5.0.2 → 6.0.0 | **frontend fails** (`npm ci` ERESOLVE) | Merge only together with #44 |
| #47 | `@capacitor/core` 8.6.3 → 9.0.0 | **frontend fails** (`npm ci` ERESOLVE) | Needs all four Capacitor packages at 9 |

## Why three PRs fail

The failing job stops at `npm ci` with `ERESOLVE`, before any build or test:

- **#44**: `@firebase/rules-unit-testing@5.0.2` has peer `firebase@^12.0.0`;
  bumping only `firebase` to 13.4.0 leaves the peer unsatisfied.
- **#45**: `@firebase/rules-unit-testing@6.0.0` has peer `firebase@^13.0.0`;
  bumping only the test helper leaves `firebase@12.19.0` unsatisfied.
- **#47**: `@capacitor/android@8.6.3` has peer `@capacitor/core@^8.6.0`; bumping
  only `@capacitor/core` to 9.0.0 breaks it. Capacitor's core, android, ios and
  cli packages must move together.

## Compatibility evidence

Each group was applied to a fresh copy of the branch (`package-lock.json`
removed, dependencies re-resolved) and built:

| Group | Versions applied | `npm install` | `npm run build` (tsc + vite + prerender + SW) | `npm run test:unit` |
| --- | --- | --- | --- | --- |
| #44 + #45 | `firebase ^13.4.0`, `@firebase/rules-unit-testing ^6.0.0` | resolved, 413 packages | pass | 52/52 pass |
| #47 family | `@capacitor/core ^9.0.0`, `@capacitor/android ^9.0.0`, `@capacitor/ios ^9.0.0`, `@capacitor/cli ^9.0.0` | resolved, 378 packages | pass | 52/52 pass |
| #48 + #43 | `lucide-react ^1.87.0`, `@types/react ^19.3.3` | resolved (lucide 1.96.0, types 19.3.4), 377 packages | pass | 52/52 pass |

`npm test` (Firestore rules emulator) was **not** run in these scratch copies —
it needs `firebase-tools` and Java. The rules emulator test is the one part of
#44/#45 that still has to run in CI on a combined branch before merging.

## Recommendations

1. Merge #41, #42, #43 and #48 individually once CI is green.
2. Replace #44 + #45 with one combined PR (both bumps together) and let CI run
   the full `npm test` including the Firestore rules emulator. Do not merge
   either alone — `npm ci` will fail.
3. Replace #47 with one PR that bumps `@capacitor/core`, `@capacitor/android`,
   `@capacitor/ios` and `@capacitor/cli` to 9 together. The Android and iOS
   native projects (`frontend/android`, `frontend/ios`) were not rebuilt here;
   a native `cap sync` build is still required before shipping.
4. Runtime smoke tests were not run for Firebase 13 or Capacitor 9: the
   evidence above is a clean install, a production build and the unit suite.
