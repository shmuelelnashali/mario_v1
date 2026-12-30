import "server-only";

import { sql } from "drizzle-orm";

import { assertSafeSqlIdent } from "./identifiers";
import { queryWorkReadOnly } from "./query";
import { hasStagingGeometry } from "./resolver";

/** A source column as rules name it, and where the raw table keeps it. */
export type RawColumnRef = { source_name: string; physical_name: string };

export type RawRow = {
  mario_id: string;
  /** Source column name → text value; `geom` holds the geometry as WKT. */
  fields: Record<string, string | null>;
};

/** Source columns of the given raw rows, all read as text. */
export async function listRawRowsByIds(input: {
  rawTable: string;
  columns: readonly RawColumnRef[];
  marioIds: readonly string[];
  /** False skips the geometry (as WKT, costly) when only columns are needed. */
  withGeometry?: boolean;
}): Promise<RawRow[]> {
  if (input.marioIds.length === 0) return [];
  const table = sql.identifier(assertSafeSqlIdent(input.rawTable));
  const hasGeometry =
    input.withGeometry !== false && (await hasStagingGeometry(input.rawTable));
  const selected = [
    sql`mario_id::text AS mario_id`,
    ...input.columns.map(
      (column, index) =>
        sql`${sql.identifier(assertSafeSqlIdent(column.physical_name))}::text AS ${sql.identifier(`c${index}`)}`,
    ),
    ...(hasGeometry ? [sql`ST_AsText(geom) AS geometry_wkt`] : []),
  ];
  const rows = await queryWorkReadOnly(
    sql`SELECT ${sql.join(selected, sql`, `)} FROM ${table}
        WHERE mario_id = ANY(${sql.param([...input.marioIds])}::uuid[])`,
  );
  return rows.map((row) => {
    const fields: Record<string, string | null> = {};
    input.columns.forEach((column, index) => {
      fields[column.source_name] = (row[`c${index}`] as string | null) ?? null;
    });
    if (hasGeometry) {
      fields.geom = (row.geometry_wkt as string | null) ?? null;
    }
    return { mario_id: String(row.mario_id), fields };
  });
}
