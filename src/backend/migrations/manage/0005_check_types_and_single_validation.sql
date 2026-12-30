ALTER TABLE "validation_issues" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "validation_row_results" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
DROP TABLE IF EXISTS "validation_issues" CASCADE;--> statement-breakpoint
DROP TABLE IF EXISTS "validation_row_results" CASCADE;--> statement-breakpoint
ALTER TABLE "rules" DROP CONSTRAINT "rules_type_chk";--> statement-breakpoint
ALTER TABLE "runs" DROP CONSTRAINT "runs_operation_type_chk";--> statement-breakpoint
-- Runs of the removed stored validation: the new check would reject them.
DELETE FROM "runs" WHERE "operation_type" = 'validation';--> statement-breakpoint
ALTER TABLE "rules" ADD CONSTRAINT "rules_type_chk" CHECK ("rules"."type" IN ('transform', 'required', 'range', 'regex', 'length', 'forbidden', 'unique'));--> statement-breakpoint
ALTER TABLE "runs" ADD CONSTRAINT "runs_operation_type_chk" CHECK (operation_type IN (
        'ingestion_import',
        'table_assignment',
        'column_suggestion',
        'value_suggestion',
        'column_fill',
        'selection_edit',
        'validate'
      ));--> statement-breakpoint
-- Ready-made check rules, one per check type: a catalog editor attaches one
-- to a field and sets its limits on the field rule. A rule the library
-- already has under the same name (or the one shared "required" rule) is
-- kept as it is.
INSERT INTO "rules" ("id", "name", "description", "action", "type", "applicable_types") VALUES
  ('RUL-SYSTEM-REQUIRED', 'חובה', 'השדה לא יכול להיות ריק, רק רווחים, או NONE / NULL / N/A', 'check', 'required', '{text,short,long,double,date,guid,bool,wkt}'),
  ('RUL-SYSTEM-RANGE', 'טווח', 'ערך בין מינימום למקסימום (אפשר רק אחד מהם)', 'check', 'range', '{short,long,double,date}'),
  ('RUL-SYSTEM-LENGTH', 'אורך טקסט', 'מספר התווים בין אורך מינימלי למקסימלי', 'check', 'length', '{text}'),
  ('RUL-SYSTEM-REGEX', 'תבנית', 'הערך כולו צריך להתאים לתבנית (ביטוי רגולרי)', 'check', 'regex', '{text,guid}'),
  ('RUL-SYSTEM-FORBIDDEN', 'ערכים אסורים', 'הערך לא יכול להיות אחד מרשימת ערכים', 'check', 'forbidden', '{text,short,long,double}'),
  ('RUL-SYSTEM-UNIQUE', 'ייחודי', 'אותו ערך לא יכול להופיע ביותר משורה אחת של אותה טבלת יעד', 'check', 'unique', '{text,short,long,double,date,guid}')
ON CONFLICT DO NOTHING;--> statement-breakpoint
-- The validation is the one source of what a row needs before it is sent:
-- a field is required because it has a "required" check. Each field without
-- one gets it, as an error; removing the field rule makes the field optional.
INSERT INTO "field_rules" ("id", "catalog_id", "table_field_id", "action", "rule_id", "severity")
SELECT 'FRL-REQ-' || tf."id", tf."catalog_id", tf."id", 'check', rule."id", 'error'
FROM "table_fields" tf
CROSS JOIN (SELECT r."id" FROM "rules" r WHERE r."type" = 'required' LIMIT 1) rule
WHERE NOT EXISTS (
  SELECT 1 FROM "field_rules" fr
  JOIN "rules" fr_rule ON fr_rule."id" = fr."rule_id"
  WHERE fr."table_field_id" = tf."id" AND fr_rule."type" = 'required'
)
ON CONFLICT DO NOTHING;
