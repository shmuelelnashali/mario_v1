import "server-only";

import { createReadStream, createWriteStream } from "node:fs";
import { mkdir, rm } from "node:fs/promises";
import { dirname } from "node:path";
import { createInterface } from "node:readline";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";

import { writeUploadTempFile } from "@/core/storage/temp";

import {
  csvRecord,
  type FeatureTableRow,
  tableColumns,
  toTableRow,
} from "./feature-table";
import type { FeatureStream } from "./features";

type DownloadInput = {
  stream: FeatureStream;
  uploadId: string;
  fileName: string;
  maxBytes: number;
  /** NDJSON staging file next to the final CSV; removed when done. */
  stagingPath: string;
  onProgress?: (loaded: number, total: number) => void;
};

export type DownloadedFeatures = {
  tempPath: string;
  sizeBytes: number;
  checksumSha256: string;
  rows: number;
};

/** Pages land on disk as NDJSON while the attribute columns are collected. */
async function stagePages(
  input: DownloadInput,
): Promise<{ columns: string[]; rows: number }> {
  const seen = new Set<string>();
  let rows = 0;

  async function* lines(): AsyncGenerator<string> {
    for await (const page of input.stream.pages) {
      const records = page.map((row) => toTableRow(row));
      for (const record of records) {
        for (const column of Object.keys(record)) {
          seen.add(column);
        }
      }
      rows += records.length;
      input.onProgress?.(
        Math.min(rows, input.stream.total),
        input.stream.total,
      );
      yield `${records.map((record) => JSON.stringify(record)).join("\n")}\n`;
    }
  }

  await mkdir(dirname(input.stagingPath), { recursive: true });
  await pipeline(Readable.from(lines()), createWriteStream(input.stagingPath));
  return { columns: tableColumns(seen), rows };
}

async function* csvLines(
  stagingPath: string,
  columns: string[],
): AsyncGenerator<string> {
  yield csvRecord(
    columns,
    Object.fromEntries(columns.map((column) => [column, column])),
  );
  const lines = createInterface({
    input: createReadStream(stagingPath),
    crlfDelay: Number.POSITIVE_INFINITY,
  });
  for await (const line of lines) {
    if (line) {
      yield csvRecord(columns, JSON.parse(line) as FeatureTableRow);
    }
  }
}

/**
 * Pulls every page of a feature stream and writes it as a CSV upload: one
 * header row with geometry, the metadata columns and the union of attributes.
 * A missing attribute is written empty and an empty text as `""`; the import
 * reads both as an empty value.
 */
export async function downloadFeaturesToCsv(
  input: DownloadInput,
): Promise<DownloadedFeatures> {
  try {
    const { columns, rows } = await stagePages(input);
    const written = await writeUploadTempFile({
      uploadId: input.uploadId,
      fileName: input.fileName,
      stream: Readable.from(csvLines(input.stagingPath, columns)),
      maxBytes: input.maxBytes,
    });
    return { ...written, rows };
  } finally {
    await rm(input.stagingPath, { force: true });
  }
}
