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
the Actions tab, optionally as a dry run). Claude Code upgrades the dependencies on a new
`bot/deps-…` branch from `testing`, following `.github/upgrade/playbook.md`. The checks
above and a Gemini review decide whether the result is pushed to `testing`; Claude gets
one round to fix what they find. Every run opens an issue assigned to the repository
owner with the report, the review and a test checklist.

The agents can't change the tests, the workflow, the security setup (`proxy.ts`,
`utils/csp.ts`, `next.config.js`) or their own configuration; a run that does is not
pushed. Changes to those are for people to make.

Setup: repository secrets `ANTHROPIC_API_KEY` and `GEMINI_API_KEY`; optionally the
repository variable `TESTING_PREVIEW_URL` (the `testing` branch preview on Vercel),
which the issue links to. The workflow file must be on `main` for the schedule to run.
