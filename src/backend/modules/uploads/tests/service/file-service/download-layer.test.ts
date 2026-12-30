import { existsSync } from "node:fs";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { parseCsvTable } from "../../../service/parsers/csv";
import { downloadFeaturesToCsv } from "../../../service/file-service/download-layer";
import type { FeatureStream } from "../../../service/file-service/features";
import type { FileServiceFeatureRow } from "../../../service/file-service/types";

let tempDir = "";

function streamOf(
  pages: FileServiceFeatureRow[][],
  total: number,
): FeatureStream {
  async function* generate() {
    for (const page of pages) {
      await Promise.resolve();
      yield page;
    }
  }
  return { total, pages: generate() };
}

function feature(
  id: string,
  geometry: string | null,
  attributes: unknown,
): FileServiceFeatureRow {
  return {
    geometry,
    feature_id: id,
    layer_name: "poles",
    file_id: "FILE-1",
    feature_attributes: JSON.stringify(attributes),
  };
}

function download(stream: FeatureStream, onProgress?: () => void) {
  return downloadFeaturesToCsv({
    stream,
    uploadId: "UPL-1",
    fileName: "poles.csv",
    maxBytes: 10_000_000,
    stagingPath: join(tempDir, "UPL-1", "download.ndjson"),
    onProgress,
  });
}

beforeEach(async () => {
  process.env.MANAGE_DATABASE_URL =
    "postgres://mario:mario@localhost:5432/mario_manage";
  process.env.WORK_DATABASE_URL =
    "postgres://mario:mario@localhost:5434/mario_work";
  process.env.AUTH_JWT_SECRET = "dev-only-change-me-jwt-secret-32b";
  tempDir = await mkdtemp(join(tmpdir(), "mario-file-service-"));
  process.env.UPLOAD_TEMP_DIR = tempDir;
});

afterEach(async () => {
  await rm(tempDir, { recursive: true, force: true });
  delete process.env.UPLOAD_TEMP_DIR;
});

describe("downloadFeaturesToCsv", () => {
  it("writes every page into one CSV with geometry, metadata and attributes", async () => {
    const pages = [
      [
        feature("1", "POINT (1 2)", [{ key: "name", value: "a" }]),
        feature("2", "POINT (3 4)", [
          { key: "name", value: 'quote "b"' },
          { key: "height", value: 12 },
        ]),
      ],
      [
        feature("3", null, [{ key: "name", value: "c, d" }]),
        feature("4", "POINT (5 6)", [{ key: "name", value: "" }]),
      ],
    ];
    const progress = vi.fn();

    const result = await download(streamOf(pages, 4), progress);

    expect(result.rows).toBe(4);
    expect(progress).toHaveBeenNthCalledWith(1, 2, 4);
    expect(progress).toHaveBeenLastCalledWith(4, 4);
    const table = await parseCsvTable(result.tempPath);
    expect(table.columns.slice(0, 3)).toEqual([
      "geometry",
      "feature_id",
      "layer_name",
    ]);
    expect(table.columns.slice(-2)).toEqual(["name", "height"]);
    expect(table.rows).toHaveLength(4);
    expect(table.rows[0]).toMatchObject({
      geometry: "POINT (1 2)",
      feature_id: "1",
      name: "a",
      height: "",
    });
    expect(table.rows[1]).toMatchObject({ name: 'quote "b"', height: "12" });
    expect(table.rows[2]).toMatchObject({ geometry: "", name: "c, d" });
    expect(table.rows[3]).toMatchObject({ name: "" });
    expect(existsSync(join(tempDir, "UPL-1", "download.ndjson"))).toBe(false);
    expect(result.sizeBytes).toBe((await readFile(result.tempPath)).length);
  });

  it("writes only the header columns when the stream is empty", async () => {
    const result = await download(streamOf([], 1));
    expect(result.rows).toBe(0);
    const text = await readFile(result.tempPath, "utf8");
    expect(text.startsWith('"geometry","feature_id"')).toBe(true);
    expect(text.trim().split("\n")).toHaveLength(1);
  });

  it("removes the staging file when a page fails", async () => {
    async function* failing(): AsyncGenerator<FileServiceFeatureRow[]> {
      await Promise.resolve();
      throw new Error("boom");
    }
    await expect(download({ total: 3, pages: failing() })).rejects.toThrow(
      "boom",
    );
    expect(existsSync(join(tempDir, "UPL-1", "download.ndjson"))).toBe(false);
  });
});
