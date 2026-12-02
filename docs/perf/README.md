# Performance Engineering

## Budgets enforced in CI

- Initial JavaScript entry chunk: 400 KB maximum per matched entry file.
- Initial CSS entry chunk: 60 KB maximum per matched entry file.
- Lighthouse CI runs twice against the built SPA on every push and pull request.
- Lighthouse minimum scores: Performance 70, Accessibility 90, SEO 90. Lighthouse is a lab signal; field Core Web Vitals should be collected separately before setting stricter thresholds.

The bundle budget uses size-limit's compressed-size measurement. Revisit the budgets after recording a stable baseline on the production deployment.

## CDN and static asset caching

Vercel serves static output through its edge network automatically. `vercel.json` assigns immutable one-year caching to Vite-hashed `/assets/*` files, and shorter stale-while-revalidate policies to copied source assets and images. Do not publish mutable files under the immutable asset path. When using another CDN, configure the origin to preserve content hashes, forward content types, enable Brotli or gzip, and invalidate only HTML or mutable asset paths on deployment.

The Express static fallback mirrors this policy for self-hosted deployments. HTML is revalidated so new asset manifests are discovered after deploy.

## HTTP API caching

Authenticated API responses contain personal career data and must not be stored by shared caches. The Express API middleware applies `Cache-Control: private, no-store` to API responses. Express ETags remain enabled for conditional request support, but no-store takes precedence for private data. If a genuinely public, immutable GET endpoint is introduced, opt it into a dedicated route-level policy (`public, max-age=60, stale-while-revalidate=300`) and verify it contains no user-specific data before enabling shared caching.

## PostgreSQL connection pooling

The application uses the node-postgres `Pool` in `src/db/index.ts` with configurable pool size, idle timeout, connection timeout, and maximum connection lifetime. This is driver-level pooling; PgBouncer is not deployed or assumed. For serverless deployments, use a managed pooler or PgBouncer in transaction mode and cap the application pool to avoid multiplying connections across instances. Keep application pool limits within the database provider's connection budget.

## Query-plan audit status

No production database credentials or representative dataset are available in this repository workflow. Therefore this document does not fabricate `EXPLAIN ANALYZE` timings. Run the statements in `queries.sql` against a seeded staging database with `EXPLAIN (ANALYZE, BUFFERS, FORMAT TEXT)`, then append the actual plan, row counts, PostgreSQL version, and dataset size here. Do not run ANALYZE on write statements against production data.

## Load-test status

The k6 scenario is in `tests/performance/api-load.js`. It requires a staging URL and a valid test-user bearer token. No p50/p95/p99 or throughput numbers are published until the test has been executed against a known deployment and dataset. The script exports a JSON summary so measured percentiles and request rate can be added here with the environment and test date.

## React profiling and long lists

The workspace uses lazy-loaded module boundaries and memoized dashboard calculations. A full React Profiler recording has not yet been captured. Profile representative dashboard, jobs, opportunities, and roadmap interactions in a production build before adding memoization; memoization without a measured render bottleneck can increase complexity. Long, unbounded result lists should use pagination or virtualization. Current lists must be measured before selecting a virtualization library because table, grid, and variable-height layouts have different constraints.

## Image pipeline

Use AVIF first, WebP second, and a source fallback. Generate multiple widths (for example 480, 768, 1200, 1600) and provide `srcSet` plus `sizes`. The shared `ResponsiveImage` component sets lazy loading and async decoding by default. Hero/LCP images should explicitly use `loading="eager"` and `fetchPriority="high"`; do not lazy-load the LCP image. Convert existing assets and migrate references as a separate content pass so visual regressions can be reviewed.
