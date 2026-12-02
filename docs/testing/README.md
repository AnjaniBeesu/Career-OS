# CareerOS testing strategy

## Commands

- `bun run test`: existing Node/Bun unit suite.
- `bun run test:unit`: unit suite with V8 coverage gates (80% lines, 75% branches, 75% functions) over `src/lib`.
- `bun run test:integration`: fetch-based tests against a running CareerOS HTTP server.
- `bun run test:contract`: validate the committed OpenAPI 3.1 contract document.
- `bun run test:e2e`: Playwright browser tests, including axe accessibility checks.
- `bun run test:coverage`: local LCOV coverage report for Codecov.

## Local execution

Start PostgreSQL using the existing database setup, then start the app with `bun run dev`. Run the HTTP suite with `API_BASE_URL=http://127.0.0.1:3000 bun run test:integration`. Install Chromium with `bunx playwright install chromium` before running Playwright.

The CI browser workflow starts the real Express/Vite server and checks the health route plus browser rendering and axe findings. The authenticated full journey is opt-in: set `E2E_TEST_EMAIL` and `E2E_TEST_PASSWORD` to a dedicated, pre-verified test account and provide a working AI provider. Never use a personal account or production credentials.

## Coverage policy

Coverage thresholds are initially scoped to `src/lib`, excluding Firebase's browser SDK bootstrap. Expand the include set as deterministic tests are added. This avoids presenting a misleading whole-repository percentage while existing route, database, and UI modules remain uninstrumented.

## API contract

`docs/api/openapi.json` is the initial versioned contract for the key public/authenticated endpoints. Keep it synchronized with route behavior; the schema test ensures structural validity and guards key paths. Add request/response schemas as routes mature.

## Visual regression

Playwright captures failure screenshots and traces. To enable approved baseline comparisons, run `bunx playwright test --update-snapshots` locally and commit the generated `tests/e2e/*.spec.ts-snapshots` files. This repository does not currently have a Chromatic/Percy project token; no third-party visual service is required.

## OAuth

`tests/oauth.mock.test.ts` uses MSW to simulate GitHub's token and identity endpoints without contacting GitHub or using real credentials.
