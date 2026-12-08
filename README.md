A web app that streamlines communication between hiring agencies and their clients.

It provides an interface to:
 - review candidate profiles
 - download candidate data as PDF
 - schedule interviews with date and time selection
 - share feedback on candidates

## Checks

- `npm run check`: typecheck, lint, unit tests (Vitest) and a production build.
- `npm run test:e2e`: end-to-end tests (Playwright) against a production build that
  talks to a local mock of the dossier API (`tests/e2e/mock-backend.ts`). Run
  `npx playwright install chromium` once first. The tests build into `.next/` with the
  mock backend's URL, so run `npm run build` again before `npm run start`.

## Monthly dependency upgrades

`.github/workflows/monthly-upgrade.yml` runs on the 1st of each month (or by hand from
the Actions tab, optionally as a dry run) on a new `bot/deps-…` branch from `testing`.
Three Claude Code sessions (Claude Opus 5.5), each starting with a fresh context:

1. **Upgrade** the dependencies (`.github/upgrade/playbook.md`), then the checks above run.
2. **Review and improve** step 1's work (`.github/upgrade/review.md`), then the checks run
   again.
3. **Final check**, read-only, with the closest look at step 2's changes
   (`.github/upgrade/final-check.md`). It approves or rejects.

The workflow pushes to `testing` only if the checks pass and step 3 approves; it never
touches `main`. Every run opens an issue assigned to the repository owner with the
report, the review notes, the final check, the cost and a test checklist for the
[`testing` preview](https://dossier-git-testing-filipkowals-projects.vercel.app/).

The sessions can't push, can't change the tests, the workflow, the security setup
(`proxy.ts`, `utils/csp.ts`, `next.config.js`) or their own configuration; a run that
changes those is not pushed. Changes to those are for people to make.

Setup: the repository secret `ANTHROPIC_API_KEY` (or `CLAUDE_CODE_OAUTH_TOKEN` from
`claude setup-token`). The workflow file must be on `main` for the schedule and the
Run button to appear.
