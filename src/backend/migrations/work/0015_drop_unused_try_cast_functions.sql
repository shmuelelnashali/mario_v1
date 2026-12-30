-- The old View SELECT used try_cast_<type>; VIEW queries no longer do.
-- try_cast_wkt stays: row validation reads geometry with it
-- (core/physical/work-validation.ts, listInvalidWkt).
DROP FUNCTION IF EXISTS try_cast_text(text);--> statement-breakpoint
DROP FUNCTION IF EXISTS try_cast_short(text);--> statement-breakpoint
DROP FUNCTION IF EXISTS try_cast_long(text);--> statement-breakpoint
DROP FUNCTION IF EXISTS try_cast_double(text);--> statement-breakpoint
DROP FUNCTION IF EXISTS try_cast_date(text);--> statement-breakpoint
DROP FUNCTION IF EXISTS try_cast_bool(text);--> statement-breakpoint
DROP FUNCTION IF EXISTS try_cast_guid(text);
