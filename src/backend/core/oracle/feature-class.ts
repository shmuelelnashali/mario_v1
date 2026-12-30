import "server-only";

import { queryOracle, type OracleSession } from "./connection";
import {
  parseItemDefinition,
  type DatasetBehavior,
  type EditorTracking,
} from "./item-definition";

export const ENTITY_ID_COLUMN = "ENTITY_ID";

export type TargetColumn = {
  name: string;
  dataType: string;
  /** Characters a text column holds; null for other types. */
  charLength: number | null;
  scale: number | null;
  isNullable: boolean;
  hasDefault: boolean;
};

export type TargetShape = {
  column: string;
  srid: number;
  /** Id of the coordinate system behind the srid (4326 for WGS84). */
  coordinateSystemId: number | null;
};

/** A feature class (or plain table) as the database describes it now. */
export type FeatureClassStructure = {
  columns: TargetColumn[];
  rowIdColumn: string | null;
  shape: TargetShape | null;
  hasUniqueEntityId: boolean;
  isVersioned: boolean;
  isArchived: boolean;
  /** Null when the geodatabase holds no definition of it. */
  behavior: DatasetBehavior | null;
  tracking: EditorTracking | null;
};

export type FeatureClass = {
  owner: string;
  tableName: string;
  structure: FeatureClassStructure;
  /** Names an ORA-00001 on ENTITY_ID may carry. Not part of the structure. */
  entityIdConstraints: string[];
};

type Target = { owner: string; tableName: string };

function text(value: unknown): string | null {
  return typeof value === "string" && value !== "" ? value : null;
}

function number(value: unknown): number | null {
  return typeof value === "number" ? value : null;
}

const TEXT_TYPES = new Set(["CHAR", "NCHAR", "VARCHAR2", "NVARCHAR2"]);

async function readColumns(
  session: OracleSession,
  target: Target,
): Promise<TargetColumn[]> {
  const rows = await queryOracle(
    session,
    `SELECT column_name, data_type, char_length, data_scale, nullable, default_length
       FROM all_tab_columns
      WHERE owner = :owner AND table_name = :tableName
      ORDER BY column_name`,
    target,
  );
  return rows.map((row) => {
    const dataType = text(row.DATA_TYPE) ?? "";
    return {
      name: text(row.COLUMN_NAME) ?? "",
      dataType,
      charLength: TEXT_TYPES.has(dataType) ? number(row.CHAR_LENGTH) : null,
      scale: number(row.DATA_SCALE),
      isNullable: row.NULLABLE === "Y",
      hasDefault: number(row.DEFAULT_LENGTH) !== null,
    };
  });
}

/** A versioned table has an adds table, `A<registration id>`. */
async function readRegistration(session: OracleSession, target: Target) {
  const [row] = await queryOracle(
    session,
    `SELECT r.rowid_column,
            (SELECT COUNT(*) FROM all_tables t
              WHERE t.owner = :owner
                AND t.table_name = 'A' || TO_CHAR(r.registration_id)) AS versioned,
            (SELECT COUNT(*) FROM sde.sde_archives a
              WHERE a.archiving_regid = r.registration_id) AS archived
       FROM sde.table_registry r
      WHERE r.owner = :owner AND r.table_name = :tableName`,
    target,
  );
  return {
    rowIdColumn: text(row?.ROWID_COLUMN),
    isVersioned: Number(row?.VERSIONED ?? 0) > 0,
    isArchived: Number(row?.ARCHIVED ?? 0) > 0,
  };
}

/** The srid is the geodatabase's own number: read, never assumed. */
async function readShape(
  session: OracleSession,
  target: Target,
): Promise<TargetShape | null> {
  const [row] = await queryOracle(
    session,
    `SELECT g.column_name, g.srid, s.cs_id
       FROM sde.st_geometry_columns g
       LEFT JOIN sde.st_spatial_references s ON s.srid = g.srid
      WHERE g.owner = :owner AND g.table_name = :tableName`,
    target,
  );
  const column = text(row?.COLUMN_NAME);
  const srid = number(row?.SRID);
  if (!column || srid === null) return null;
  return { column, srid, coordinateSystemId: number(row?.CS_ID) };
}

/** Unique indexes over ENTITY_ID alone, and the constraints that use them. */
async function readEntityIdConstraints(
  session: OracleSession,
  target: Target,
): Promise<string[]> {
  const rows = await queryOracle(
    session,
    `SELECT i.owner || '.' || i.index_name AS index_name,
            (SELECT MIN(c.owner || '.' || c.constraint_name) FROM all_constraints c
              WHERE c.owner = i.table_owner AND c.table_name = i.table_name
                AND c.index_name = i.index_name
                AND c.constraint_type IN ('P', 'U')) AS constraint_name
       FROM all_indexes i
      WHERE i.table_owner = :owner AND i.table_name = :tableName
        AND i.uniqueness = 'UNIQUE' AND i.status = 'VALID'
        AND (SELECT COUNT(*) FROM all_ind_columns ic
              WHERE ic.index_owner = i.owner AND ic.index_name = i.index_name) = 1
        AND EXISTS (SELECT 1 FROM all_ind_columns ic
              WHERE ic.index_owner = i.owner AND ic.index_name = i.index_name
                AND ic.column_name = '${ENTITY_ID_COLUMN}')`,
    target,
  );
  return rows.flatMap((row) =>
    [text(row.INDEX_NAME), text(row.CONSTRAINT_NAME)].filter(
      (name) => name !== null,
    ),
  );
}

async function readDefinition(session: OracleSession, target: Target) {
  const [row] = await queryOracle(
    session,
    `SELECT definition FROM sde.gdb_items_vw WHERE UPPER(physicalname) = :name`,
    { name: `${target.owner}.${target.tableName}` },
  );
  const xml = text(row?.DEFINITION);
  return xml ? parseItemDefinition(xml) : null;
}

/** Null when the owner has no such table. */
export async function readFeatureClass(
  session: OracleSession,
  tableName: string,
): Promise<FeatureClass | null> {
  const target = { owner: session.owner, tableName };
  const columns = await readColumns(session, target);
  if (columns.length === 0) return null;
  const registration = await readRegistration(session, target);
  const shape = await readShape(session, target);
  const entityIdConstraints = await readEntityIdConstraints(session, target);
  const definition = await readDefinition(session, target);
  return {
    ...target,
    structure: {
      columns,
      ...registration,
      shape,
      hasUniqueEntityId: entityIdConstraints.length > 0,
      behavior: definition?.behavior ?? null,
      tracking: definition?.tracking ?? null,
    },
    entityIdConstraints,
  };
}
