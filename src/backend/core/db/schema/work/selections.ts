import { sql } from "drizzle-orm";
import {
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
} from "drizzle-orm/pg-core";

// Relative, like every schema import: drizzle-kit loads these files itself.
import type { SelectionRound } from "../../../query/filter-model";

/**
 * A user's row selection on one Dataset: an ordered log of rounds, folded in
 * order on read (`add` → OR, `sub` → AND NOT). Kept on the server rather than
 * in the browser so every query — the grids' rows, the counts, the map and
 * server-side work — resolves the same selection with one translator.
 *
 * In the work DB, beside the rows it selects: the map's tile function runs
 * there (through Martin) and can read it, which it could not in manage. No
 * foreign keys across the two databases: `user_id` and `dataset_id` name
 * manage rows, and deleting a Dataset deletes its selections explicitly
 * (uploads' delete-dataset), as it does its drawn areas and map views.
 *
 * The map reads it through `map_key`: `predicate` is the rounds compiled
 * once by the server, as a condition on one raw row `r` with its values in
 * `params` (core/physical/stored-condition.ts), the same way map_views
 * stores a filter. The tile function never compiles rounds itself.
 */
export const datasetSelections = pgTable(
  "dataset_selections",
  {
    userId: text("user_id").notNull(),
    datasetId: text("dataset_id").notNull(),
    rounds: jsonb("rounds").$type<SelectionRound[]>().notNull().default([]),
    /** Bumped on every write; lets a client tell a stale answer from a fresh one. */
    rev: integer("rev").notNull().default(0),
    /**
     * What tile URLs name this selection by: random, so a URL does not carry
     * who the user is. Stable for the row's life; `rev` changes instead.
     */
    mapKey: text("map_key")
      .notNull()
      .unique()
      .default(sql`'MSL-' || md5(random()::text || clock_timestamp()::text)`),
    /** The raw table `predicate` was compiled against; a tile of another draws nothing. */
    rawTable: text("raw_table"),
    /** Null when nothing is selected: every feature then reads unpicked. */
    predicate: text("predicate"),
    params: jsonb("params").$type<(string | number | null | string[])[]>(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.datasetId] })],
);
