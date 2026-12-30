import "server-only";

import { stat } from "node:fs/promises";

import { buildColumnsFromSourceNames } from "@/core/physical";

import { parseLayerTable, type DetectedFormat } from "./parsers";
import {
  csvSourceHeadersMatch,
  openCsvImport,
  readCsvHeaderNames,
} from "./parsers/csv";
import { openJsonImport } from "./parsers/json";
import type * as repo from "../repository";
import { uploadWorkDir } from "./shared";

export type ColumnConfig = NonNullable<
  Awaited<ReturnType<typeof repo.listLayers>>[number]["columnConfig"]
>;

export type RowIterable =
  AsyncIterable<Record<string, string>> | Iterable<Record<string, string>>;

export type OpenedImport = {
  columnConfig: ColumnConfig;
  csvFilePath?: string;
  rows?: RowIterable;
  rowCount: number | null;
};

export async function openImportForCopy(input: {
  detectedFormat: DetectedFormat;
  tempPath: string;
  layerKey: string;
  sourceColumns?: string[];
  columnConfig: ColumnConfig | null;
  onBytes?: (loaded: number, total: number) => void;
}): Promise<OpenedImport> {
  if (input.detectedFormat === "csv") {
    const headers = await readCsvHeaderNames(input.tempPath);
    const columnConfig = resolveColumnConfig(input.columnConfig, headers);
    const sourceNames = columnConfig.map((column) => column.source_name);
    if (csvSourceHeadersMatch(headers, sourceNames)) {
      return { columnConfig, csvFilePath: input.tempPath, rowCount: null };
    }
    const opened = await openCsvImport(input.tempPath, {
      onBytes: (loaded) => {
        input.onBytes?.(loaded, loaded);
      },
    });
    return {
      columnConfig: resolveColumnConfig(input.columnConfig, opened.columns),
      rows: opened.rows,
      rowCount: null,
    };
  }
  if (input.detectedFormat === "json") {
    const opened = await openJsonImport(input.tempPath, input.layerKey, {
      columns: input.sourceColumns,
      onBytes: input.onBytes,
    });
    return {
      columnConfig: resolveColumnConfig(input.columnConfig, opened.columns),
      rows: opened.rows,
      rowCount: opened.rowCount,
    };
  }
  const size = (await stat(input.tempPath)).size;
  if (size > 0) {
    input.onBytes?.(0, size);
  }
  const table = await parseLayerTable({
    format: input.detectedFormat,
    filePath: input.tempPath,
    workDir: uploadWorkDir(input.tempPath),
    layerKey: input.layerKey,
    onBytes: size > 0 ? input.onBytes : undefined,
  });
  if (size > 0) {
    input.onBytes?.(size, size);
  }
  return {
    columnConfig: resolveColumnConfig(input.columnConfig, table.columns),
    rows: table.rows,
    rowCount: table.rows.length,
  };
}

function resolveColumnConfig(
  configured: ColumnConfig | null,
  sourceColumns: string[],
): ColumnConfig {
  if (configured && configured.length > 0) {
    return configured;
  }
  return buildColumnsFromSourceNames(sourceColumns).map((column, index) => ({
    source_name: sourceColumns[index] ?? column.physicalName,
    physical_name: column.physicalName,
    pg_type: column.pgType,
    nullable: column.nullable,
    sample_values: [],
  }));
}

export async function* projectSourceRows(
  rows: RowIterable,
  sourceNames: string[],
): AsyncGenerator<string[]> {
  for await (const row of rows) {
    yield sourceNames.map((sourceName) => row[sourceName] ?? "");
  }
}
