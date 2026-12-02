# ADR 0002: Shared application types and API contracts

- Status: Accepted
- Date: 2026-12-03

## Context

The React client and Express server need consistent definitions for data exchanged across the API. Duplicated request and response shapes can drift.

## Decision

Use `src/types/careeros.ts` as the existing shared application type module for frontend/backend TypeScript contracts. Keep transport DTOs in this shared location rather than redefining the same public shape independently in each layer.

Document API route groups alongside the implementation and evolve toward schema-validated, generated OpenAPI contracts as request and response validation is standardized.

## Consequences

- Shared domain types have one source of truth.
- The current API still contains route-local request parsing and response shapes. A generated OpenAPI document and runtime schema validation are not yet complete; they must be introduced incrementally without claiming undocumented routes are fully specified.
