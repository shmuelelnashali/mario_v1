-- entity_status on every work (enrichment) table: untagged / tagged / ready.
-- New tables get it from core/physical/staging-sql.ts; this adds it to the
-- ones already imported. The server computes it after each write to a row.
DO $$
DECLARE
  work_table text;
BEGIN
  FOR work_table IN
    SELECT table_name FROM information_schema.tables
     WHERE table_schema = 'public' AND table_name LIKE 'stg\_enr\_%'
  LOOP
    EXECUTE format(
      'ALTER TABLE %I ADD COLUMN IF NOT EXISTS "entity_status" text NOT NULL DEFAULT ''untagged''',
      work_table);
  END LOOP;
END $$;
