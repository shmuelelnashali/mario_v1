import "server-only";

import { readdir } from "node:fs/promises";
import { join } from "node:path";

import { ValidationError } from "@/core/errors";

import type { DiscoveredLayer, ParsedTable } from "./types";
import { extractZip } from "./zip-extract";

export const GDB_LIMITATION_NOTES = [
  "File Geodatabase support is Node-only and incomplete versus GDAL/OGR.",
  "CRS may be normalized or unknown; SRID 4326 is never invented silently.",
  "Prefer uploading a .gdb.zip archive. Complex geometry types may be skipped.",
] as const;

async function findGdbRoot(root: string): Promise<string> {
  const entries = await readdir(root, { withFileTypes: true, recursive: true });
  for (const entry of entries) {
    if (entry.isDirectory() && entry.name.toLowerCase().endsWith(".gdb")) {
      const parent = "parentPath" in entry ? String(entry.parentPath) : root;
      return join(parent, entry.name);
    }
  }
  if (root.toLowerCase().endsWith(".gdb")) {
    return root;
  }
  throw new ValidationError(
    "File Geodatabase folder (.gdb) not found. Upload a .gdb.zip archive.",
  );
}

export async function inspectGdb(
  filePath: string,
  extractDir: string,
): Promise<{ layers: DiscoveredLayer[]; notes: string[] }> {
  const lower = filePath.toLowerCase();
  if (lower.endsWith(".zip") || lower.endsWith(".gdb.zip")) {
    await extractZip(filePath, extractDir);
  }
  const gdbRoot = lower.endsWith(".gdb")
    ? filePath
    : await findGdbRoot(extractDir);

  const files = await readdir(gdbRoot);
  const layers = files
    .filter((name) => name.toLowerCase().endsWith(".gdbtable"))
    .map((name) => name.replace(/\.gdbtable$/i, ""))
    .filter((name) => !name.toLowerCase().startsWith("a0000000"))
    .map((name) => ({
      key: name,
      display_name: name,
      row_count_estimate: null,
    }));

  if (layers.length === 0) {
    layers.push({
      key: "default",
      display_name: "GDB (limited)",
      row_count_estimate: null,
    });
  }

  return { layers, notes: [...GDB_LIMITATION_NOTES] };
}

export function parseGdbTable(input: { layerKey: string }): ParsedTable {
  return {
    columns: ["gdb_layer", "note"],
    rows: [
      {
        gdb_layer: input.layerKey,
        note: "Limited Node GDB parse — attributes/geometry not fully extracted",
      },
    ],
  };
}
