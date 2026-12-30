CREATE OR REPLACE FUNCTION try_cast_text(raw text)
RETURNS text
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT raw;
$$;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION try_cast_short(raw text)
RETURNS smallint
LANGUAGE plpgsql
IMMUTABLE
AS $$
BEGIN
  RETURN trim(raw)::smallint;
EXCEPTION WHEN others THEN
  RETURN NULL;
END;
$$;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION try_cast_long(raw text)
RETURNS integer
LANGUAGE plpgsql
IMMUTABLE
AS $$
BEGIN
  RETURN trim(raw)::integer;
EXCEPTION WHEN others THEN
  RETURN NULL;
END;
$$;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION try_cast_double(raw text)
RETURNS double precision
LANGUAGE plpgsql
IMMUTABLE
AS $$
BEGIN
  RETURN trim(raw)::double precision;
EXCEPTION WHEN others THEN
  RETURN NULL;
END;
$$;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION try_cast_date(raw text)
RETURNS timestamptz
LANGUAGE plpgsql
IMMUTABLE
AS $$
BEGIN
  RETURN trim(raw)::timestamptz;
EXCEPTION WHEN others THEN
  RETURN NULL;
END;
$$;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION try_cast_bool(raw text)
RETURNS boolean
LANGUAGE plpgsql
IMMUTABLE
AS $$
BEGIN
  IF lower(trim(raw)) IN ('true', 't', '1', 'yes') THEN
    RETURN true;
  END IF;
  IF lower(trim(raw)) IN ('false', 'f', '0', 'no') THEN
    RETURN false;
  END IF;
  RETURN NULL;
END;
$$;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION try_cast_guid(raw text)
RETURNS uuid
LANGUAGE plpgsql
IMMUTABLE
AS $$
BEGIN
  RETURN trim(raw)::uuid;
EXCEPTION WHEN others THEN
  RETURN NULL;
END;
$$;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION try_cast_wkt(raw text)
RETURNS text
LANGUAGE plpgsql
IMMUTABLE
AS $$
BEGIN
  IF raw IS NULL OR trim(raw) = '' THEN
    RETURN NULL;
  END IF;
  PERFORM ST_GeomFromText(trim(raw));
  RETURN trim(raw);
EXCEPTION WHEN others THEN
  RETURN NULL;
END;
$$;
