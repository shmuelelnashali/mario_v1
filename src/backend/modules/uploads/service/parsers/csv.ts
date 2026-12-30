import "server-only";

import { createReadStream } from "node:fs";
import { parse } from "csv-parse";

import { cellString } from "./cell-value";
import type { DiscoveredLayer, ParsedTable } from "./types";

export async function inspectCsv(filePath: string): Promise<DiscoveredLayer[]> {
  await parseCsvTable(filePath, 50);
  return [
    {
      key: "default",
      display_name: "CSV",
      row_count_estimate: null,
    },
  ];
}

function createCsvParser() {
  return parse({
    columns: true,
    bom: true,
    relax_column_count: true,
    skip_empty_lines: true,
    trim: true,
  });
}

function normalizeRecord(record: unknown): Record<string, string> {
  if (record == null || typeof record !== "object" || Array.isArray(record)) {
    return {};
  }
  const normalized: Record<string, string> = {};
  for (const [key, value] of Object.entries(record)) {
    normalized[key] = cellString(value);
  }
  return normalized;
}

export async function parseCsvTable(
  filePath: string,
  maxRows = Number.POSITIVE_INFINITY,
): Promise<ParsedTable> {
  const rows: Record<string, string>[] = [];
  let columns: string[] = [];

  await new Promise<void>((resolve, reject) => {
    const parser = createCsvParser();
    const file = createReadStream(filePath);
    let isSettled = false;
    const finish = () => {
      if (isSettled) {
        return;
      }
      isSettled = true;
      resolve();
    };
    const fail = (error: unknown) => {
      if (isSettled) {
        return;
      }
      isSettled = true;
      reject(error instanceof Error ? error : new Error("CSV parse failed"));
    };

    file.on("error", fail);
    file
      .pipe(parser)
      .on("data", (record: unknown) => {
        const normalized = normalizeRecord(record);
        if (columns.length === 0) {
          columns = Object.keys(normalized);
        }
        if (rows.length >= maxRows) {
          finish();
          file.destroy();
          parser.destroy();
          return;
        }
        rows.push(normalized);
      })
      .on("error", fail)
      .on("end", () => finish());
  });

  return { columns, rows };
}

export type CsvImportOptions = {
  onBytes?: (loaded: number) => void;
};

export async function countCsvDataRows(filePath: string): Promise<number> {
  let lines = 0;
  let lastByte = -1;
  const file = createReadStream(filePath);
  for await (const chunk of file) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    let offset = 0;
    while (offset < buffer.length) {
      const found = buffer.indexOf(0x0a, offset);
      if (found < 0) {
        break;
      }
      lines += 1;
      offset = found + 1;
    }
    if (buffer.length > 0) {
      lastByte = buffer[buffer.length - 1] ?? -1;
    }
  }
  if (lastByte >= 0 && lastByte !== 0x0a) {
    lines += 1;
  }
  return Math.max(lines - 1, 0);
}

export async function readCsvHeaderNames(filePath: string): Promise<string[]> {
  const preview = await parseCsvTable(filePath, 1);
  return preview.columns;
}

export function csvSourceHeadersMatch(
  fileHeaders: string[],
  sourceNames: string[],
): boolean {
  if (fileHeaders.length === 0 || fileHeaders.length !== sourceNames.length) {
    return false;
  }
  return fileHeaders.every((name, index) => name === sourceNames[index]);
}

export async function openCsvImport(
  filePath: string,
  options?: CsvImportOptions,
): Promise<{
  columns: string[];
  rows: AsyncIterable<Record<string, string>>;
}> {
  const columns = await readCsvHeaderNames(filePath);
  return {
    columns,
    rows: iterateCsvRows(filePath, options?.onBytes),
  };
}

function noteFileBytes(
  chunk: Buffer | string,
  onBytes: ((loaded: number) => void) | undefined,
  loaded: { bytes: number },
): void {
  if (!onBytes) {
    return;
  }
  loaded.bytes +=
    typeof chunk === "string" ? Buffer.byteLength(chunk) : chunk.length;
  onBytes(loaded.bytes);
}

async function* iterateCsvRows(
  filePath: string,
  onBytes?: (loaded: number) => void,
): AsyncGenerator<Record<string, string>> {
  const file = createReadStream(filePath);
  const loaded = { bytes: 0 };
  file.on("data", (chunk: Buffer | string) => {
    noteFileBytes(chunk, onBytes, loaded);
  });
  const parser = file.pipe(createCsvParser());
  try {
    for await (const record of parser) {
      yield normalizeRecord(record);
    }
  } finally {
    file.destroy();
    parser.destroy();
  }
}
