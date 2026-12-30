-- Validation results on every work (enrichment) table:
--   validation_issues  jsonb — the row's failed checks (NULL = not checked;
--                      [] = valid). Written by the validation module only;
--                      the row_version is not bumped by it.
--   validation_status  text  — derived from it: 'error' / 'warning' / 'ok' /
--                      NULL. A plain column, so the grids show and filter it.
-- New work tables get both from core/physical/staging-sql.ts; this adds them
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
      'ALTER TABLE %I ADD COLUMN IF NOT EXISTS "validation_issues" jsonb', work_table);
    EXECUTE format(
      'ALTER TABLE %I ADD COLUMN IF NOT EXISTS "validation_status" text GENERATED ALWAYS AS ('
      || 'CASE WHEN "validation_issues" IS NULL THEN NULL'
      || ' WHEN "validation_issues" @> ''[{"severity":"error"}]''::jsonb THEN ''error'''
      || ' WHEN "validation_issues" <> ''[]''::jsonb THEN ''warning'''
      || ' ELSE ''ok'' END) STORED', work_table);
  END LOOP;
END $$;
