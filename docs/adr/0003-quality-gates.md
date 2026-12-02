# ADR 0003: Automated code-quality gates

- Status: Accepted
- Date: 2026-12-03

## Context

TypeScript compilation alone does not enforce consistent static analysis or formatting. Quality checks need to run consistently for changes entering the main branch.

## Decision

Adopt ESLint's recommended JavaScript and TypeScript rules, Prettier for formatting, strict TypeScript compiler mode, and CI steps that fail on lint warnings or formatting drift.

## Consequences

- CI now runs lint, formatting validation, tests, TypeScript validation, and a production build.
- Existing explicit `any` usage is known technical debt and is not yet blocked by ESLint. It must be removed before enabling `@typescript-eslint/no-explicit-any` as an error.
- `noUncheckedIndexedAccess` is not enabled yet because it requires a separate type-narrowing migration and validation pass.
