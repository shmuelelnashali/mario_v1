import "server-only";

import { ValidationError } from "@/core/errors";

import type { DataType } from "../schemas";
import { isTranslatedCompanion, isViewFieldUsable } from "./views-fields";

const VIEW_NAME = /^[A-Z][A-Z0-9_]*_VIEW$/;
const SIMPLE_IDENT = /^[A-Za-z][A-Za-z0-9_]*$/;
// NVARCHAR2 holds at most 4000 bytes, which is 2000 characters in AL16UTF16.
const MAX_NVARCHAR2_LENGTH = 2000;
const ORACLE_RESERVED_WORDS = new Set(
  `ACCESS ADD ALL ALTER AND ANY AS ASC AUDIT BETWEEN BY CHAR CHECK CLUSTER
  COLUMN COMMENT COMPRESS CONNECT CREATE CURRENT DATE DECIMAL DEFAULT DELETE
  DESC DISTINCT DROP ELSE EXCLUSIVE EXISTS FILE FLOAT FOR FROM GRANT GROUP
  HAVING IDENTIFIED IMMEDIATE IN INCREMENT INDEX INITIAL INSERT INTEGER
  INTERSECT INTO IS LEVEL LIKE LOCK LONG MAXEXTENTS MINUS MLSLABEL MODE MODIFY
  NOAUDIT NOCOMPRESS NOT NOWAIT NULL NUMBER OF OFFLINE ON ONLINE OPTION OR
  ORDER PCTFREE PRIOR PRIVILEGES PUBLIC RAW RENAME RESOURCE REVOKE ROW ROWID
  ROWNUM ROWS SELECT SESSION SET SHARE SIZE SMALLINT START SUCCESSFUL SYNONYM
  SYSDATE TABLE THEN TO TRIGGER UID UNION UNIQUE UPDATE USER VALIDATE VALUES
  VARCHAR VARCHAR2 VIEW WHENEVER WHERE WITH`.split(/\s+/),
);

export type ViewSqlTable = {
  id: string;
  key: string;
  sde_owner: string;
};

type ViewSqlColumnSource = {
  tableId: string;
  fieldKey: string;
  physicalName: string;
  dataType: DataType;
  typeParams: Record<string, unknown>;
};

function quoteIdent(value: string): string {
  const trimmed = value.trim();
  if (SIMPLE_IDENT.test(trimmed)) {
    const upper = trimmed.toUpperCase();
    return ORACLE_RESERVED_WORDS.has(upper) ? `"${upper}"` : upper;
  }
  return `"${trimmed.replaceAll('"', '""')}"`;
}

function fromClause(table: ViewSqlTable): string {
  const tableName = quoteIdent(table.key);
  const owner = table.sde_owner.trim();
  if (owner === "") {
    return `${tableName} ${tableName}`;
  }
  return `${quoteIdent(owner)}.${tableName} ${tableName}`;
}

function nvarcharType(typeParams: Record<string, unknown>): string {
  const maxLength = typeParams.max_length;
  const length =
    typeof maxLength === "number" && maxLength > 0
      ? Math.min(maxLength, MAX_NVARCHAR2_LENGTH)
      : MAX_NVARCHAR2_LENGTH;
  return `NVARCHAR2(${length})`;
}

/** CAST types follow the SDE column types; running the statement stays open. */
function sdeSqlType(
  dataType: DataType,
  typeParams: Record<string, unknown>,
): string {
  switch (dataType) {
    case "text":
      return nvarcharType(typeParams);
    case "short":
      return "NUMBER(5)";
    case "long":
      return "NUMBER(10)";
    case "double":
      return "FLOAT";
    case "date":
      return typeParams.with_time === true ? "TIMESTAMP" : "DATE";
    case "guid":
      return "NVARCHAR2(36)";
    case "bool":
      return "NUMBER(1)";
    case "wkt":
      return "ST_GEOMETRY";
    default: {
      const exhaustive: never = dataType;
      return exhaustive;
    }
  }
}

function sourceFor(
  sources: readonly ViewSqlColumnSource[],
  tableId: string,
  fieldKey: string,
): ViewSqlColumnSource | undefined {
  return sources.find(
    (source) => source.tableId === tableId && source.fieldKey === fieldKey,
  );
}

function typeForField(
  sources: readonly ViewSqlColumnSource[],
  fieldKey: string,
): { dataType: DataType; typeParams: Record<string, unknown> } {
  const found = sources.find((source) => source.fieldKey === fieldKey);
  if (!found) {
    return { dataType: "text", typeParams: {} };
  }
  return { dataType: found.dataType, typeParams: found.typeParams };
}

function selectItem(input: {
  table: ViewSqlTable;
  fieldKey: string;
  sources: readonly ViewSqlColumnSource[];
}): string {
  const alias = quoteIdent(input.table.key);
  const output = quoteIdent(input.fieldKey);
  const source = sourceFor(input.sources, input.table.id, input.fieldKey);
  if (source) {
    return `${alias}.${quoteIdent(source.physicalName)} AS ${output}`;
  }
  const missing = typeForField(input.sources, input.fieldKey);
  return `CAST(NULL AS ${sdeSqlType(missing.dataType, missing.typeParams)}) AS ${output}`;
}

function selectBranch(input: {
  table: ViewSqlTable;
  fieldKeys: readonly string[];
  sources: readonly ViewSqlColumnSource[];
}): string {
  const columns = input.fieldKeys.map((fieldKey) =>
    selectItem({ table: input.table, fieldKey, sources: input.sources }),
  );
  return `SELECT ${columns.join(", ")}\nFROM ${fromClause(input.table)}`;
}

/**
 * Builds CREATE VIEW text for SDE from catalog tables and selected fields.
 * Does not connect to SDE or create the database object.
 */
export function buildCreateViewSql(input: {
  name: string;
  tables: readonly ViewSqlTable[];
  fieldKeys: readonly string[];
  sources: readonly ViewSqlColumnSource[];
}): string {
  const name = input.name.trim();
  if (!VIEW_NAME.test(name)) {
    throw new ValidationError("Query name cannot be used in CREATE VIEW");
  }
  const fieldKeys = input.fieldKeys.filter(
    (fieldKey) => !isTranslatedCompanion(fieldKey),
  );
  const sources = input.sources.filter((source) =>
    isViewFieldUsable({
      key: source.fieldKey,
      physicalName: source.physicalName,
    }),
  );
  const branches = input.tables.map((table) =>
    selectBranch({ table, fieldKeys, sources }),
  );
  return `CREATE VIEW ${name} AS\n${branches.join("\nUNION ALL\n")}`;
}
