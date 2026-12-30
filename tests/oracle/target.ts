import { readFileSync } from "node:fs";
import path from "node:path";

import oracledb from "oracledb";

export const OWNER = "GIS_OWNER";
export const OWNER_PASSWORD = "owner_test";

export type Admin = oracledb.Connection;

/** A SYSTEM session, on a database where the SDE stand-in is installed. */
export async function connectAdmin(): Promise<Admin> {
  const admin = await oracledb.getConnection({
    user: "SYSTEM",
    password: process.env.ORACLE_TEST_SYSTEM_PASSWORD,
    connectString: process.env.ORACLE_DATABASE_URL,
  });
  const installed = await admin.execute(
    "SELECT 1 FROM all_users WHERE username = 'SDE'",
  );
  if (installed.rows?.length) return admin;
  const script = readFileSync(
    path.join(import.meta.dirname, "sde-emulation.sql"),
    "utf8",
  );
  for (const statement of script.split(/^\/$/m)) {
    const body = statement.replace(/^--.*$/gm, "").trim();
    if (!body) continue;
    const isBlock = /\bEND;$/.test(body);
    await admin.execute(isBlock ? body : body.replace(/;$/, ""));
  }
  return admin;
}

const DEFINITION = `<DETableInfo>
  <EditorTrackingEnabled>true</EditorTrackingEnabled>
  <CreatorFieldName></CreatorFieldName>
  <CreatedAtFieldName></CreatedAtFieldName>
  <EditorFieldName>LAST_USER</EditorFieldName>
  <EditedAtFieldName>LAST_UPDATE</EditedAtFieldName>
  <IsTimeInUTC>true</IsTimeInUTC>
  <RelationshipClassNames></RelationshipClassNames>
</DETableInfo>`;

/** A feature class registered as the geodatabase would register it. */
export async function createFeatureClass(
  admin: Admin,
  name: string,
  {
    hasShape = true,
    title = "NCLOB",
  }: { hasShape?: boolean; title?: string } = {},
): Promise<void> {
  await admin.execute(
    `CREATE TABLE ${OWNER}.${name} (
       objectid NUMBER(38) NOT NULL, entity_id NVARCHAR2(255), title ${title},
       amount NUMBER(38), active NUMBER(38), seen_at TIMESTAMP(6),
       last_user NVARCHAR2(255), last_update TIMESTAMP(6)
       ${hasShape ? ", shape sde.st_geometry" : ""})`,
  );
  await admin.execute(
    `CREATE UNIQUE INDEX ${OWNER}.${name}_e ON ${OWNER}.${name} (entity_id)`,
  );
  await admin.execute(
    `INSERT INTO sde.table_registry VALUES (sde.next_id.NEXTVAL, :1, :2, 'OBJECTID')`,
    [name, OWNER],
  );
  await admin.execute(`INSERT INTO sde.gdb_items_vw VALUES (:1, :2)`, [
    `${OWNER}.${name}`,
    DEFINITION,
  ]);
  if (hasShape) {
    // The geodatabase numbers its spatial references itself.
    await admin.execute(
      `MERGE INTO sde.st_spatial_references t USING (SELECT 300001 AS srid FROM dual) s
         ON (t.srid = s.srid)
       WHEN NOT MATCHED THEN INSERT VALUES (300001, 'GCS_WGS_1984', 4326)`,
    );
    await admin.execute(
      `INSERT INTO sde.st_geometry_columns VALUES (:1, :2, 'SHAPE', NULL, 300001)`,
      [OWNER, name],
    );
  }
  await admin.commit();
}

export async function dropFeatureClass(
  admin: Admin,
  name: string,
): Promise<void> {
  await admin.execute(`DROP TABLE ${OWNER}.${name} PURGE`);
  await admin.execute(`DELETE FROM sde.table_registry WHERE table_name = :1`, [
    name,
  ]);
  await admin.execute(
    `DELETE FROM sde.st_geometry_columns WHERE table_name = :1`,
    [name],
  );
  await admin.execute(`DELETE FROM sde.gdb_items_vw WHERE physicalname = :1`, [
    `${OWNER}.${name}`,
  ]);
  await admin.commit();
}

export async function readTarget(admin: Admin, name: string, columns: string) {
  const result = await admin.execute<Record<string, unknown>>(
    `SELECT ${columns} FROM ${OWNER}.${name} t ORDER BY entity_id`,
    [],
    {
      outFormat: oracledb.OUT_FORMAT_OBJECT,
      fetchTypeHandler: (column) =>
        column.dbType === oracledb.DB_TYPE_NCLOB
          ? { type: oracledb.STRING }
          : undefined,
    },
  );
  return result.rows ?? [];
}
