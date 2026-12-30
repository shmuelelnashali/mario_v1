-- Matches Node createSystemId: `{PREFIX}-{26 Crockford base32 chars}` (ULID).
CREATE OR REPLACE FUNCTION gen_system_id(prefix text)
RETURNS text
LANGUAGE plpgsql
VOLATILE
AS $$
DECLARE
  crock constant text := '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
  ts bigint;
  entropy bytea;
  out_text text := '';
  i int;
  acc numeric;
  n int;
BEGIN
  IF prefix IS NULL OR btrim(prefix) = '' THEN
    RAISE EXCEPTION 'prefix required';
  END IF;

  ts := (extract(epoch from clock_timestamp()) * 1000)::bigint;
  FOR i IN REVERSE 9..0 LOOP
    out_text := out_text || substr(crock, ((ts / (32 ^ i)::bigint) % 32)::int + 1, 1);
  END LOOP;

  entropy := gen_random_bytes(10);
  acc := 0;
  FOR i IN 0..9 LOOP
    acc := acc * 256 + get_byte(entropy, i);
  END LOOP;
  FOR i IN REVERSE 15..0 LOOP
    n := mod(div(acc, (32::numeric ^ i)), 32)::int;
    out_text := out_text || substr(crock, n + 1, 1);
  END LOOP;

  RETURN upper(btrim(prefix)) || '-' || out_text;
END;
$$;
