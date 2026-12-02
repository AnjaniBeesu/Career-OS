# CareerOS engineering quality

This document records the current quality baseline and the remaining work required to make the engineering claims auditable.

## Quality gates

- ESLint runs with `--max-warnings=0`.
- Prettier validates repository formatting in CI.
- TypeScript runs with `strict: true`.
- Automated unit and database integration tests run in CI.
- The production Vite build is part of CI.

## Current architecture

- Express route registration is split by feature under `src/server/routes/`.
- Shared frontend/backend domain types currently live in `src/types/careeros.ts`.
- Database entities are defined centrally through Drizzle in `src/db/schema.ts`.
- AI career workflows are implemented in the server AI service modules.
- Main workspace views are lazy-loaded.

## Work still required before claiming the full target standard

1. Remove explicit `any` types and unsafe casts, then enable `@typescript-eslint/no-explicit-any`.
2. Enable `noUncheckedIndexedAccess` after resolving the additional type errors it exposes.
3. Finish extracting each of the eight pillars into a domain service and feature-owned schema boundary where appropriate, with dedicated tests. Existing route modules and central Drizzle schema do not yet prove that every pillar has its own complete service/schema/test suite.
4. Standardize route error responses and add a common Express error-handling contract. Existing handlers still return some route-specific error messages.
5. Add a generated OpenAPI specification from validated route contracts. A hand-maintained route inventory is not equivalent to generated API documentation.
6. Add an interactive Storybook instance, or a maintained component workbench with isolated states, accessibility checks, and visual regression coverage.
7. Expand component and route tests beyond the current source-level regression coverage.

These items are intentionally listed as outstanding rather than described as implemented.
