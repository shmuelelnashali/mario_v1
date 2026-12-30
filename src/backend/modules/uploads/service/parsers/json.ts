import "server-only";

import { createReadStream } from "node:fs";
import { readFile, stat } from "node:fs/promises";

import { cellString } from "./cell-value";
import {
  featureToRow,
  featuresToTable,
  geometrySourceCell,
  isFeatureCollection,
  isGeometrySourceColumn,
} from "./geojson";
import type { DiscoveredLayer, ParsedTable } from "./types";

export type JsonByteProgress = (loaded: number, total: number) => void;

const GEOJSON_LAYER_KEY = "features";

function flattenObject(
  value: Record<string, unknown>,
  prefix: string,
): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, child] of Object.entries(value)) {
    const next = prefix ? `${prefix}.${key}` : key;
    if (!prefix && isGeometrySourceColumn(key)) {
      const geometryCell = geometrySourceCell(child);
      if (geometryCell != null) {
        out[key] = geometryCell;
        continue;
      }
    }
    if (child != null && typeof child === "object" && !Array.isArray(child)) {
      Object.assign(out, flattenObject(child as Record<string, unknown>, next));
    } else {
      out[next] = cellString(child);
    }
  }
  return out;
}

function flatten(value: unknown, prefix = ""): Record<string, string> {
  if (value == null) {
    return prefix ? { [prefix]: "" } : {};
  }
  if (typeof value === "object" && !Array.isArray(value)) {
    return flattenObject(value as Record<string, unknown>, prefix);
  }
  return {
    [prefix || "value"]: cellString(value),
  };
}

function asObjectArrays(data: unknown): { key: string; rows: unknown[] }[] {
  if (Array.isArray(data)) {
    return [{ key: "default", rows: data }];
  }
  if (data && typeof data === "object") {
    const entries = Object.entries(data as Record<string, unknown>).filter(
      ([, value]) => Array.isArray(value),
    );
    if (entries.length > 0) {
      return entries.map(([key, value]) => ({
        key,
        rows: value as unknown[],
      }));
    }
    return [{ key: "default", rows: [data] }];
  }
  return [{ key: "default", rows: [] }];
}

function asBuffer(chunk: string | Buffer): Buffer {
  return typeof chunk === "string" ? Buffer.from(chunk) : chunk;
}

async function readJsonFile(
  filePath: string,
  onBytes?: JsonByteProgress,
): Promise<unknown> {
  if (!onBytes) {
    return JSON.parse(await readFile(filePath, "utf8")) as unknown;
  }
  const size = (await stat(filePath)).size;
  if (size <= 0) {
    onBytes(0, 0);
    return JSON.parse(await readFile(filePath, "utf8")) as unknown;
  }
  onBytes(0, size);
  const chunks: Buffer[] = [];
  let loaded = 0;
  for await (const chunk of createReadStream(filePath)) {
    const buffer = asBuffer(chunk as string | Buffer);
    chunks.push(buffer);
    loaded += buffer.length;
    onBytes(loaded, size);
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8")) as unknown;
}

function layersOf(data: unknown): DiscoveredLayer[] {
  if (isFeatureCollection(data)) {
    return [
      {
        key: GEOJSON_LAYER_KEY,
        display_name: "GeoJSON",
        row_count_estimate: data.features.length,
      },
    ];
  }
  return asObjectArrays(data).map((entry) => ({
    key: entry.key,
    display_name: entry.key === "default" ? "JSON" : entry.key,
    row_count_estimate: entry.rows.length,
  }));
}

function tableOf(
  data: unknown,
  layerKey: string,
  maxRows: number,
): ParsedTable {
  if (isFeatureCollection(data)) {
    return featuresToTable(data.features.slice(0, maxRows));
  }
  const layer =
    asObjectArrays(data).find((entry) => entry.key === layerKey) ??
    asObjectArrays(data)[0];
  if (!layer) {
    return { columns: [], rows: [] };
  }
  const flattened = layer.rows.slice(0, maxRows).map((row) => flatten(row));
  const columns = [...new Set(flattened.flatMap((row) => Object.keys(row)))];
  const rows = flattened.map((row) => {
    const normalized: Record<string, string> = {};
    for (const column of columns) {
      normalized[column] = row[column] ?? "";
    }
    return normalized;
  });
  return { columns, rows };
}

export async function inspectJsonWithSamples(
  filePath: string,
  sampleRows: number,
  onBytes?: JsonByteProgress,
): Promise<{
  layers: DiscoveredLayer[];
  samples: Record<string, ParsedTable>;
}> {
  const data = await readJsonFile(filePath, onBytes);
  const layers = layersOf(data);
  const samples = Object.fromEntries(
    layers.map((layer) => [layer.key, tableOf(data, layer.key, sampleRows)]),
  );
  return { layers, samples };
}

export async function parseJsonTable(
  filePath: string,
  layerKey: string,
  options?: { maxRows?: number; onBytes?: JsonByteProgress },
): Promise<ParsedTable> {
  return tableOf(
    await readJsonFile(filePath, options?.onBytes),
    layerKey,
    options?.maxRows ?? Number.POSITIVE_INFINITY,
  );
}

function normalizeRow(
  record: Record<string, string>,
  columns: string[],
): Record<string, string> {
  const normalized: Record<string, string> = {};
  for (const column of columns) {
    normalized[column] = record[column] ?? "";
  }
  return normalized;
}

function resolveImportColumns(
  configured: string[] | undefined,
  discovered: string[],
): string[] {
  if (configured && configured.length > 0) {
    return configured;
  }
  return discovered;
}

function geoJsonColumnUnion(features: GeoJSON.Feature[]): string[] {
  const columnSet = new Set<string>();
  for (const feature of features) {
    for (const key of featureToRow(feature).keys) {
      columnSet.add(key);
    }
  }
  return [...columnSet];
}

function flattenedColumnUnion(rawRows: unknown[]): string[] {
  const columnSet = new Set<string>();
  for (const row of rawRows) {
    for (const key of Object.keys(flatten(row))) {
      columnSet.add(key);
    }
  }
  return [...columnSet];
}

function* yieldNormalizedRows(
  records: Iterable<Record<string, string>>,
  columns: string[],
): Generator<Record<string, string>> {
  for (const record of records) {
    yield normalizeRow(record, columns);
  }
}

function openGeoJsonImport(
  data: GeoJSON.FeatureCollection,
  configuredColumns: string[] | undefined,
): {
  columns: string[];
  rows: Iterable<Record<string, string>>;
  rowCount: number;
} {
  const columns = resolveImportColumns(
    configuredColumns,
    geoJsonColumnUnion(data.features),
  );
  return {
    columns,
    rowCount: data.features.length,
    rows: yieldNormalizedRows(
      (function* () {
        for (const feature of data.features) {
          yield featureToRow(feature).record;
        }
      })(),
      columns,
    ),
  };
}

function openPlainJsonImport(
  data: unknown,
  layerKey: string,
  configuredColumns: string[] | undefined,
): {
  columns: string[];
  rows: Iterable<Record<string, string>>;
  rowCount: number;
} {
  const layer =
    asObjectArrays(data).find((entry) => entry.key === layerKey) ??
    asObjectArrays(data)[0];
  const rawRows = layer?.rows ?? [];
  const columns = resolveImportColumns(
    configuredColumns,
    flattenedColumnUnion(rawRows),
  );
  return {
    columns,
    rowCount: rawRows.length,
    rows: yieldNormalizedRows(
      (function* () {
        for (const row of rawRows) {
          yield flatten(row);
        }
      })(),
      columns,
    ),
  };
}

export async function openJsonImport(
  filePath: string,
  layerKey: string,
  options?: {
    columns?: string[];
    onBytes?: JsonByteProgress;
  },
): Promise<{
  columns: string[];
  rows: Iterable<Record<string, string>>;
  rowCount: number;
}> {
  const data = await readJsonFile(filePath, options?.onBytes);
  if (isFeatureCollection(data)) {
    return openGeoJsonImport(data, options?.columns);
  }
  return openPlainJsonImport(data, layerKey, options?.columns);
}
