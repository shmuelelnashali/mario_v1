import { index, jsonb, pgTable, text, timestamp } from "drizzle-orm/pg-core";

/**
 * The filter on screen, compiled once for the map's tile function. A tile
 * request is a GET Martin answers by calling `dataset_tiles` directly, so the
 * filter cannot travel with it as JSON to be compiled again in SQL — the POC
 * kept two compilers (TypeScript and PL/pgSQL) and they drifted apart. Here
 * the server compiles it with the same code the grids use and stores the SQL;
 * the tile URL carries only the id.
 *
 * `predicate` reads the raw row as `r`; its values stay bound, never spliced
 * into the text: it reads them from `params` (a JSON array), which the tile
 * function binds as one parameter (core/physical/stored-condition.ts). The
 * id is a hash of table, predicate and values, so the same filter is one row
 * and one set of cacheable tile URLs.
 */
export const mapViews = pgTable(
  "map_views",
  {
    id: text("id").primaryKey(),
    datasetId: text("dataset_id").notNull(),
    rawTable: text("raw_table").notNull(),
    predicate: text("predicate").notNull(),
    params: jsonb("params")
      .$type<(string | number | null | string[])[]>()
      .notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [index("map_views_dataset_idx").on(table.datasetId)],
);
