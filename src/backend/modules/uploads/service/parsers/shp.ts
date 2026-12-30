import "server-only";

import { access, readFile, readdir } from "node:fs/promises";
import { join } from "node:path";
import { open as openShapefile } from "shapefile";

import { ValidationError } from "@/core/errors";

import { featureToRow, GEOMETRY_SOURCE_COLUMN } from "./geojson";
import type { DiscoveredLayer, ParsedTable } from "./types";
import { extractZip } from "./zip-extract";

async function findShpPath(root: string): Promise<string> {
  const entries = await readdir(root, { withFileTypes: true, recursive: true });
  for (const entry of entries) {
    if (entry.isFile() && entry.name.toLowerCase().endsWith(".shp")) {
      const parent = "parentPath" in entry ? String(entry.parentPath) : root;
      return join(parent, entry.name);
    }
  }
  throw new ValidationError("Shapefile (.shp) not found in upload");
}

async function resolveShpPath(
  filePath: string,
  extractDir: string,
): Promise<string> {
  if (!filePath.toLowerCase().endsWith(".zip")) {
    return filePath;
  }
  await extractZip(filePath, extractDir);
  return findShpPath(extractDir);
}

async function openLocalShapefile(shpPath: string) {
  const shpBytes = await readFile(shpPath);
  const dbfPath = shpPath.replace(/\.shp$/i, ".dbf");
  let dbfBytes: Buffer | undefined;
  try {
    await access(dbfPath);
    dbfBytes = await readFile(dbfPath);
  } catch {
    dbfBytes = undefined;
  }
  if (dbfBytes) {
    return openShapefile(shpBytes, dbfBytes);
  }
  return openShapefile(shpBytes);
}

export async function inspectShp(
  filePath: string,
  extractDir: string,
): Promise<DiscoveredLayer[]> {
  const shpPath = await resolveShpPath(filePath, extractDir);
  const source = await openLocalShapefile(shpPath);
  let count = 0;
  while (count < 10_000) {
    const result = await source.read();
    if (result.done) {
      break;
    }
    count += 1;
  }
  return [
    {
      key: "default",
      display_name: "Shapefile",
      row_count_estimate: count,
    },
  ];
}

export async function parseShpTable(
  filePath: string,
  extractDir: string,
  maxRows = Number.POSITIVE_INFINITY,
): Promise<ParsedTable> {
  const shpPath = await resolveShpPath(filePath, extractDir);
  const source = await openLocalShapefile(shpPath);
  const rows: Record<string, string>[] = [];
  const columnSet = new Set<string>([GEOMETRY_SOURCE_COLUMN]);

  while (rows.length < maxRows) {
    const result = await source.read();
    if (result.done || !result.value) {
      break;
    }
    const { record, keys } = featureToRow(result.value);
    for (const key of keys) {
      columnSet.add(key);
    }
    rows.push(record);
  }

  const columns = [...columnSet];
  return {
    columns,
    rows: rows.map((row) => {
      const normalized: Record<string, string> = {};
      for (const column of columns) {
        normalized[column] = row[column] ?? "";
      }
      return normalized;
    }),
  };
}
