# CareerOS testing strategy

## Commands

- `bun run test`: run all top-level Node test files. HTTP and API contract tests expect a running CareerOS server; PostgreSQL integration tests run when `RUN_DB_INTEGRATION=true`.
- `bun run test:unit`: run the OAuth state unit suite with enforced V8 coverage thresholds: 80% lines, 75% branches, and 75% functions. The enforced coverage scope is only `src/lib/oauthState.ts`.
- `bun run test:ci`: run the coverage-gated OAuth state suite and the remaining unit, HTTP integration, API contract, and security regression tests. Each test file is selected once in this command.
- `bun run test:integration`: run HTTP integration tests against a running CareerOS server.
- `bun run test:contract`: validate the committed OpenAPI 3.1 contract and its live health response.
- `bun run test:e2e`: run Playwright browser tests, including axe accessibility checks and an authenticated cross-module workflow covering Discover reads, Roadmap milestones, skill tracking, learning items, projects, saved opportunities, resumes, job applications, and AI-agent conversations.
- `bun run test:coverage`: generate a broader local LCOV report for files under `src/lib`, excluding Firebase's browser SDK bootstrap. This report does not enforce the focused `test:unit` thresholds.

## Local execution

Start PostgreSQL using the existing database setup, then start the app with `bun run dev`. Run the HTTP suite with `TEST_BASE_URL=http://127.0.0.1:3000 bun run test:integration`. Install Chromium with `bunx playwright install chromium` before running Playwright. To run the PostgreSQL-backed security-store tests, configure the database and set `RUN_DB_INTEGRATION=true`.

## Coverage policy

Coverage thresholds are currently enforced only for `src/lib/oauthState.ts`. The separate `test:coverage` command can produce a broader report for `src/lib`, excluding `src/lib/firebase.ts`, but it does not impose repository-wide thresholds. Expand enforced coverage gradually as deterministic tests are added for encryption, authentication, security middleware, and critical server logic. Do not describe the focused OAuth-state threshold as whole-library or whole-repository coverage.

## Workflow responsibilities

Both GitHub Actions workflows are manually triggered with `workflow_dispatch`:

- **CareerOS quality checks** runs lint, formatting, the non-browser test suite, TypeScript validation, production build, bundle-size checks, and Lighthouse CI.
- **CareerOS browser tests** provisions the test database and application server, then runs the Playwright browser and accessibility suites.

The workflows intentionally have separate responsibilities. The quality workflow does not run Playwright, and the browser workflow does not rerun unit or HTTP integration tests.

## Feature workflow coverage

`tests/e2e/career-journey.spec.ts` exercises authenticated persistence workflows through the real HTTP API after registering and verifying a test account. It checks representative create/update/delete operations for roadmap milestones, skills, learning items, projects, saved opportunities, resumes, and job applications, plus Discover retrieval and AI-agent conversation creation/retrieval. This is workflow-level regression coverage for the API-backed parts of the eight pillars; it does not validate Gemini output quality, external provider availability, every UI interaction, or every feature branch. Those require dedicated deterministic service tests and additional browser scenarios.

## API contract

`docs/api/openapi.json` is the initial versioned contract for the key public/authenticated endpoints. Keep it synchronized with route behavior; the schema test ensures structural validity and guards key paths. Add request/response schemas as routes mature.

## Visual regression

Playwright captures failure screenshots and traces. To enable approved baseline comparisons, run `bunx playwright test --update-snapshots` locally and commit the generated `tests/e2e/*.spec.ts-snapshots` files. This repository does not currently have a Chromatic/Percy project token; no third-party visual service is required.

## OAuth

`tests/oauth.mock.test.ts` uses MSW to simulate GitHub's token and identity endpoints without contacting GitHub or using real credentials.