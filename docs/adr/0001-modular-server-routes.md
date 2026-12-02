# ADR 0001: Modular server route registration

- Status: Accepted
- Date: 2026-12-03

## Context

The original API route implementation concentrated many unrelated endpoints in one large module. This made feature ownership, review, and targeted testing harder.

## Decision

Keep `src/server/routes.ts` as the composition root and register feature-specific route modules from `src/server/routes/`. Shared middleware and route helpers belong in `routeUtils.ts`; domain and AI logic should remain outside the route-registration layer.

## Consequences

- Route groups can be reviewed and evolved independently.
- The composition root makes the API surface discoverable.
- Route modules still use the shared database schema and existing service layer. This is not yet a fully isolated service/schema/test package for every pillar; that separation remains an architectural improvement to complete.
