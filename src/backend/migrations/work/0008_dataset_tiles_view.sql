-- dataset_tiles (0004) learns the filter on screen: each feature carries
-- `filtered_out` (1 when the filter hides it, else 0), and the map dims those.
-- Named for the exception, not for `matched`: a tile without the property —
-- one cached from before this migration — reads 0 in the WebGL style, and
-- must then draw its features as usual rather than dim them all.
--   /dataset_tiles/{z}/{x}/{y}?table=<stg_raw_…>&view=<MVW-…>
--
-- The filter is not compiled here. The server compiles it with the same code
-- as the grids' rows and counts, and stores the condition in map_views (0007)
-- under an id; the URL carries only that id. The POC compiled the filter a
-- second time in PL/pgSQL, and the two compilers drifted apart.
--
-- The stored condition reads the raw row as `r` and its values from $6, a
-- jsonb array bound here by USING — never spliced into the text
-- (core/physical/stored-condition.ts). A view of another table, or one that
-- no longer exists, matches nothing: every feature dimmed, never the wrong
-- filter shown as the right one. No view: nothing is filtered out.
--
-- Matching features are ranked first under the feature cap, so a filtered
-- feature is never culled in favour of one the filter hides (as in the POC).
-- Otherwise as 0004: largest first, mario_id as tiebreak.
CREATE OR REPLACE FUNCTION public.dataset_tiles(
  z integer,
  x integer,
  y integer,
  query_params json DEFAULT '{}'::json
)
  RETURNS bytea
  LANGUAGE plpgsql
  STABLE
  PARALLEL SAFE
AS $$
DECLARE
  requested_table text := query_params->>'table';
  requested_view  text := query_params->>'view';
  hidden_sql      text := '0';
  view_params     jsonb := '[]'::jsonb;
  tile_deg        double precision := 180.0 / (2 ^ z);
  bounds          geometry;
  simplify_tol    double precision;
  min_area        double precision;
  min_length      double precision;
  max_features    integer;
  mvt             bytea;
BEGIN
  IF requested_table IS NULL
     OR requested_table !~ '^stg_raw_[a-z0-9]{1,16}$'
     OR NOT EXISTS (
       SELECT 1
         FROM public.geometry_columns
        WHERE f_table_schema = 'public'
          AND f_table_name = requested_table
          AND f_geometry_column = 'geom'
     ) THEN
    RETURN ''::bytea;
  END IF;

  IF requested_view IS NOT NULL THEN
    IF requested_view ~ '^MVW-[0-9a-f]{32}$' THEN
      -- No row: SELECT INTO leaves both NULL, and the COALESCEs below
      -- turn that into "matches nothing".
      SELECT '(CASE WHEN ' || v.predicate || ' THEN 0 ELSE 1 END)', v.params
        INTO hidden_sql, view_params
        FROM public.map_views v
       WHERE v.id = requested_view
         AND v.raw_table = requested_table;
    ELSE
      hidden_sql := NULL;
    END IF;
    hidden_sql := COALESCE(hidden_sql, '1');
    view_params := COALESCE(view_params, '[]'::jsonb);
  END IF;

  bounds := ST_MakeEnvelope(
    -180.0 + x * tile_deg,
    90.0 - (y + 1) * tile_deg,
    -180.0 + (x + 1) * tile_deg,
    90.0 - y * tile_deg,
    4326
  );

  -- Tolerances in degrees (areas in deg²), the units of the 4326 grid.
  IF z <= 4 THEN
    simplify_tol := 0.05;    min_area := 0.000001;  min_length := 0.2;  max_features := 3000;
  ELSIF z <= 7 THEN
    simplify_tol := 0.005;   min_area := 0.0000002; min_length := 0.05; max_features := 8000;
  ELSIF z <= 10 THEN
    simplify_tol := 0.0005;  min_area := 0.0;       min_length := 0.0;  max_features := 15000;
  ELSIF z <= 13 THEN
    simplify_tol := 0.00005; min_area := 0.0;       min_length := 0.0;  max_features := 25000;
  ELSE
    simplify_tol := 0.0;     min_area := 0.0;       min_length := 0.0;  max_features := 50000;
  END IF;

  EXECUTE format(
    $q$
    SELECT ST_AsMVT(tile, 'dataset', 4096, 'geom')
      FROM (
        SELECT
          ST_AsMVTGeom(
            CASE WHEN $1 > 0 THEN ST_Simplify(r.geom, $1, true) ELSE r.geom END,
            $2::box2d, 4096, 64, true
          ) AS geom,
          r.mario_id::text AS mario_id,
          %2$s AS filtered_out
        FROM public.%1$I r
        WHERE r.geom && $2
          AND CASE ST_Dimension(r.geom)
                WHEN 2 THEN ($3 = 0.0 OR ST_Area(r.geom) >= $3)
                WHEN 1 THEN ($5 = 0.0 OR ST_Length(r.geom) >= $5)
                ELSE true
              END
        ORDER BY
          filtered_out,
          CASE ST_Dimension(r.geom)
            WHEN 2 THEN ST_Area(r.geom)
            WHEN 1 THEN ST_Length(r.geom)
            ELSE 0
          END DESC,
          r.mario_id
        LIMIT $4
      ) AS tile
     WHERE tile.geom IS NOT NULL
    $q$,
    requested_table,
    hidden_sql
  ) INTO mvt USING simplify_tol, bounds, min_area, max_features, min_length, view_params;

  RETURN COALESCE(mvt, ''::bytea);
END;
$$;
