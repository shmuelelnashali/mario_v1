import "server-only";

import {
  readFeatureClass,
  type FeatureClass,
  type OracleSession,
} from "@/core/oracle";
import {
  listCommitGeometryTypes,
  listStagingColumns,
  type CommitRowsScope,
} from "@/core/physical";
import { getCatalogTable } from "@/modules/catalog/public";
import type { DataType, StandardSnapshot } from "@/modules/standards/public";

import { PublishError } from "../../errors";
import * as repo from "../../repository";
import {
  planColumns,
  type PlannedColumn,
  type PublishField,
} from "./column-plan";
import {
  featureClassName,
  kindOfGeometry,
  oracleName,
  type FeatureClassKind,
} from "./feature-class-name";
import { structureChanges, structureFacts } from "./structure";

/** A target table of a Commit: its account, its fields and its rows. */
export type TargetTable = {
  scope: CommitRowsScope;
  key: string;
  owner: string;
  password: string;
  fields: PublishField[];
  /** Fields the Dataset has a column for; the rest are written empty. */
  fieldKeys: string[];
  geometryField: string | null;
};

/** A feature class that was checked and may be written to. */
export type WritableClass = { target: FeatureClass; columns: PlannedColumn[] };

export type WritableClasses = ReadonlyMap<FeatureClassKind, WritableClass>;

function fieldsOf(snapshot: StandardSnapshot, tableKey: string) {
  return snapshot.fields
    .filter((field) => field.table_key === tableKey)
    .map((field): PublishField => ({
      physicalName: field.physical_name,
      dataType: field.data_type as DataType,
      typeParams: field.type_params,
      isId: field.is_id,
    }));
}

export async function loadTargetTable(input: {
  catalogId: string;
  snapshot: StandardSnapshot;
  scope: CommitRowsScope;
}): Promise<TargetTable> {
  const { catalogId, snapshot, scope } = input;
  const table = await getCatalogTable(catalogId, scope.targetTableId);
  if (!table?.is_active) {
    throw new PublishError(
      `Target table ${table?.key ?? scope.targetTableId} is not active`,
    );
  }
  if (!table.sde_owner || !table.sde_password) {
    throw new PublishError(`Target table ${table.key} has no SDE account`);
  }
  const fields = fieldsOf(snapshot, table.key);
  if (fields.filter((field) => field.isId).length !== 1) {
    throw new PublishError(`Target table ${table.key} has no single id field`);
  }
  const geometry = fields.filter((field) => field.dataType === "wkt");
  if (geometry.length > 1) {
    throw new PublishError(
      `Target table ${table.key} has ${geometry.length} geometry fields, a feature class takes one`,
    );
  }
  const existing = new Set(
    (await listStagingColumns(scope.workTable, "enrichment")).map(
      (column) => column.name,
    ),
  );
  const isExisting = (name: string) => existing.has(name);
  return {
    scope,
    key: table.key,
    owner: oracleName(table.sde_owner, "SDE owner"),
    password: table.sde_password,
    fields,
    fieldKeys: fields
      .filter((field) => field.dataType !== "wkt")
      .map((field) => field.physicalName)
      .filter(isExisting),
    geometryField:
      geometry.map((field) => field.physicalName).find(isExisting) ?? null,
  };
}

async function acceptStructure(
  table: TargetTable,
  target: FeatureClass,
): Promise<string[]> {
  const key = {
    catalogTableId: table.scope.targetTableId,
    owner: target.owner,
    tableName: target.tableName,
  };
  const facts = structureFacts(target.structure);
  const accepted = await repo.findAcceptedStructure(key);
  if (accepted) return structureChanges(accepted, facts);
  await repo.insertAcceptedStructure(key, facts);
  return [];
}

async function checkClass(
  session: OracleSession,
  table: TargetTable,
  kind: FeatureClassKind,
): Promise<WritableClass> {
  const name = featureClassName(table.key, kind);
  const label = `${table.owner}.${name}`;
  const target = await readFeatureClass(session, name);
  if (!target) throw new PublishError(`${label} does not exist`);
  const { columns, problems } = planColumns({
    fields: table.fields,
    structure: target.structure,
    isEmptyKind: kind === "EMPTY",
  });
  if (problems.length > 0) {
    throw new PublishError(
      `${label} cannot be written: ${problems.join("; ")}`,
    );
  }
  const changes = await acceptStructure(table, target);
  if (changes.length > 0) {
    throw new PublishError(
      `${label} changed since it was accepted: ${changes.join("; ")}`,
    );
  }
  return { target, columns };
}

/** Check every feature class the waiting rows need, before any is written. */
export async function checkClasses(
  session: OracleSession,
  table: TargetTable,
): Promise<WritableClasses> {
  const types = await listCommitGeometryTypes(table.scope, table.geometryField);
  const kinds = new Set(types.map(kindOfGeometry));
  const classes = new Map<FeatureClassKind, WritableClass>();
  for (const kind of kinds) {
    if (kind) classes.set(kind, await checkClass(session, table, kind));
  }
  return classes;
}
