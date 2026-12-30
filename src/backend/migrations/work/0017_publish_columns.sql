-- Publishing columns on every work (enrichment) table:
--   commit_id           the Commit the row was approved into
--   publish_started_at  a write of the row to the external target may have happened
--   published_at        the row is known to be there
--   publish_error       why the target refused it (it is not there)
-- New work tables get them, and the index, from core/physical; this adds them
-- to the tables that already exist.
DO $$
DECLARE
  work_table text;
BEGIN
  FOR work_table IN
    SELECT table_name FROM information_schema.tables
     WHERE table_schema = 'public' AND table_name LIKE 'stg\_enr\_%'
  LOOP
    EXECUTE format(
      'ALTER TABLE %I ADD COLUMN IF NOT EXISTS "commit_id" text,'
      || ' ADD COLUMN IF NOT EXISTS "publish_started_at" timestamptz,'
      || ' ADD COLUMN IF NOT EXISTS "published_at" timestamptz,'
      || ' ADD COLUMN IF NOT EXISTS "publish_error" text', work_table);
    EXECUTE format(
      'CREATE INDEX IF NOT EXISTS %I ON %I ("commit_id", "row_id") WHERE "commit_id" IS NOT NULL',
      work_table || '_commit_idx', work_table);
  END LOOP;
END $$;
