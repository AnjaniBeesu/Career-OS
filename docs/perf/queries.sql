-- Run against a seeded staging database.
-- Capture output with: EXPLAIN (ANALYZE, BUFFERS, FORMAT TEXT) <query>;
-- Replace :user_id with a representative integer before running.

EXPLAIN (ANALYZE, BUFFERS, FORMAT TEXT)
SELECT * FROM profiles WHERE user_id = 1001;

EXPLAIN (ANALYZE, BUFFERS, FORMAT TEXT)
SELECT * FROM skills WHERE user_id = 1001 ORDER BY created_at DESC;

EXPLAIN (ANALYZE, BUFFERS, FORMAT TEXT)
SELECT * FROM milestones WHERE user_id = 1001 ORDER BY order_index ASC;

EXPLAIN (ANALYZE, BUFFERS, FORMAT TEXT)
SELECT * FROM learning_items WHERE user_id = 1001 ORDER BY updated_at DESC;

EXPLAIN (ANALYZE, BUFFERS, FORMAT TEXT)
SELECT * FROM projects WHERE user_id = 1001 ORDER BY updated_at DESC;

EXPLAIN (ANALYZE, BUFFERS, FORMAT TEXT)
SELECT * FROM saved_opportunities WHERE user_id = 1001 ORDER BY created_at DESC;

EXPLAIN (ANALYZE, BUFFERS, FORMAT TEXT)
SELECT * FROM job_applications WHERE user_id = 1001 ORDER BY updated_at DESC;

EXPLAIN (ANALYZE, BUFFERS, FORMAT TEXT)
SELECT * FROM notifications WHERE user_id = 1001 ORDER BY created_at DESC;
