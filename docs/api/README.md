# API documentation status

The API is served under `/api`. Route registration is composed in `src/server/routes.ts` and split into feature modules under `src/server/routes/`.

| CareerOS area                     | Route module                                    |
| --------------------------------- | ----------------------------------------------- |
| Authentication and account access | `authRoutes.ts`                                 |
| Dashboard and onboarding          | `dashboardRoutes.ts`                            |
| Skills                            | `skillsRoutes.ts`                               |
| Discover                          | `discoverRoutes.ts`                             |
| Roadmap                           | `roadmapRoutes.ts`                              |
| Learn & Upskill                   | `learningRoutes.ts`                             |
| Build & Showcase                  | `projectsRoutes.ts`                             |
| Opportunities                     | `opportunitiesRoutes.ts`                        |
| Professional Identity             | `identityRoutes.ts`                             |
| Internships & Jobs                | `jobsRoutes.ts`                                 |
| AI Career Agent                   | `agentRoutes.ts`                                |
| Integrations and notifications    | `integrationRoutes.ts`, `notificationRoutes.ts` |

Most user-specific endpoints require an authenticated session. AI-intensive endpoints additionally apply the AI usage quota middleware where configured.

This is a route-module inventory, not a complete OpenAPI specification. Request and response schemas are not yet consistently declared in a machine-readable form, so generated Swagger documentation is tracked as outstanding engineering work in `docs/quality-engineering.md`.
