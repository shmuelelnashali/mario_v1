import { sql } from "drizzle-orm";
import {
  check,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

import { datasets } from "./datasets";

export const physicalRegistry = pgTable(
  "physical_registry",
  {
    id: text("id").primaryKey(),
    datasetId: text("dataset_id")
      .notNull()
      .references(() => datasets.id, { onDelete: "cascade" }),
    kind: text("kind").notNull(),
    physicalName: text("physical_name").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("physical_registry_physical_name_uidx").on(table.physicalName),
    check("physical_registry_kind_chk", sql`kind IN ('raw', 'enrichment')`),
  ],
);
