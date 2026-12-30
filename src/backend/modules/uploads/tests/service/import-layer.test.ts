import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/modules/datasets/public", () => ({
  setDatasetRawColumns: vi.fn(),
}));

vi.mock("node:fs/promises", () => ({
  stat: vi.fn(() => Promise.resolve({ size: 100 })),
}));

vi.mock("@/core/ids", () => ({
  createSystemId: () => "TBL-1",
}));

vi.mock("@/core/physical", () => ({
  buildColumnsFromSourceNames: vi.fn(() => []),
  countStagingRows: vi.fn(() => Promise.resolve(4)),
  createRawAndEnrichmentTables: vi.fn(() =>
    Promise.resolve({
      rawPhysicalName: "stg_raw",
      enrichmentPhysicalName: "stg_enr",
      rawRegistryId: "REG-1",
      enrichmentRegistryId: "REG-2",
    }),
  ),
  indexRawTable: vi.fn(),
  indexStepCount: (columnCount: number, withGeometry: boolean) =>
    columnCount + (withGeometry ? 1 : 0) + 1,
  loadRawRows: vi.fn(),
  seedEnrichmentRows: vi.fn(
    (input: { onSeeded?: (loaded: number) => void }) => {
      input.onSeeded?.(4);
      return Promise.resolve();
    },
  ),
}));

vi.mock("../../service/parsers", () => ({
  parseLayerTable: vi.fn(),
}));

vi.mock("../../service/parsers/csv", () => ({
  openCsvImport: vi.fn(),
  countCsvDataRows: vi.fn(),
  readCsvHeaderNames: vi.fn(),
  csvSourceHeadersMatch: vi.fn(() => false),
}));

vi.mock("../../service/parsers/json", () => ({
  openJsonImport: vi.fn(
    (
      _filePath: string,
      _layerKey: string,
      options?: { onBytes?: (loaded: number, total: number) => void },
    ) => {
      options?.onBytes?.(0, 100);
      options?.onBytes?.(40, 100);
      options?.onBytes?.(100, 100);
      return Promise.resolve({
        columns: ["name"],
        rowCount: 1,
        rows: (async function* () {
          await Promise.resolve();
          yield { name: "a" };
        })(),
      });
    },
  ),
}));

vi.mock("../../repository", () => ({
  insertPhysicalRegistry: vi.fn(),
  updateLayerImportResult: vi.fn(),
}));

import {
  countStagingRows,
  createRawAndEnrichmentTables,
  indexRawTable,
  loadRawRows,
} from "@/core/physical";
import * as repo from "../../repository";
import {
  countCsvDataRows,
  csvSourceHeadersMatch,
  openCsvImport,
  readCsvHeaderNames,
} from "../../service/parsers/csv";
import { importSelectedLayer } from "../../service/import-layer";

const updateLayerImportResult = vi.mocked(repo.updateLayerImportResult);
const readHeaders = vi.mocked(readCsvHeaderNames);
const headersMatch = vi.mocked(csvSourceHeadersMatch);

describe("importSelectedLayer", () => {
  beforeEach(() => {
    updateLayerImportResult.mockReset();
    updateLayerImportResult.mockResolvedValue(null);
    readHeaders.mockReset();
    headersMatch.mockReset();
    headersMatch.mockReturnValue(false);
    vi.mocked(openCsvImport).mockReset();
    vi.mocked(countCsvDataRows).mockReset();
    vi.mocked(loadRawRows).mockReset();
    vi.mocked(loadRawRows).mockResolvedValue(undefined);
  });

  it("stores the counted rows before indexing starts", async () => {
    const order: string[] = [];
    updateLayerImportResult.mockImplementation((_id, patch) => {
      order.push(
        patch.importedRows !== undefined && patch.rawPhysicalId === undefined
          ? "count"
          : "register",
      );
      return Promise.resolve(null);
    });

    await importSelectedLayer({
      uploadId: "UPL-1",
      datasetId: "DST-1",
      detectedFormat: "json",
      tempPath: "/tmp/file.json",
      layer: {
        id: "LYR-1",
        sourceLayerKey: "roads",
        columnConfig: [
          {
            source_name: "name",
            physical_name: "name",
            pg_type: "text",
            nullable: true,
            sample_values: [],
          },
        ],
      },
      workColumns: [],
      createdPhysical: [],
      onStage: (stage) => {
        order.push(stage);
        return Promise.resolve();
      },
    });

    expect(countStagingRows).toHaveBeenCalledWith("stg_raw");
    expect(order.indexOf("count")).toBeGreaterThan(
      order.indexOf("copying_raw:roads"),
    );
    expect(order.indexOf("count")).toBeLessThan(
      order.indexOf("indexing:roads"),
    );
    expect(updateLayerImportResult).toHaveBeenCalledWith("LYR-1", {
      importedRows: 4,
    });
  });

  it("promotes a plain-JSON geometry column to PostGIS geom", async () => {
    await importSelectedLayer({
      uploadId: "UPL-1",
      datasetId: "DST-1",
      detectedFormat: "json",
      tempPath: "/tmp/file.json",
      layer: {
        id: "LYR-1",
        sourceLayerKey: "points",
        columnConfig: [
          {
            source_name: "name",
            physical_name: "name",
            pg_type: "text",
            nullable: true,
            sample_values: [],
          },
          {
            source_name: "geometry",
            physical_name: "geometry",
            pg_type: "text",
            nullable: true,
            sample_values: [],
          },
        ],
      },
      workColumns: [],
      createdPhysical: [],
    });

    expect(createRawAndEnrichmentTables).toHaveBeenCalledWith(
      expect.objectContaining({ withGeometry: true }),
    );
    expect(loadRawRows).toHaveBeenCalledWith(
      expect.objectContaining({ geometryColumn: "geometry" }),
    );
    expect(indexRawTable).toHaveBeenCalledWith(
      expect.objectContaining({ withGeometry: true }),
    );
  });

  it("reports counted units for tables, rows, indexes, and registration", async () => {
    vi.mocked(createRawAndEnrichmentTables).mockImplementation((input) => {
      input.onCreated?.(1);
      input.onCreated?.(2);
      return Promise.resolve({
        rawPhysicalName: "stg_raw",
        enrichmentPhysicalName: "stg_enr",
        rawRegistryId: "REG-1",
        enrichmentRegistryId: "REG-2",
      });
    });
    vi.mocked(loadRawRows).mockImplementation((input) => {
      input.onLoaded?.(1);
      return Promise.resolve();
    });
    vi.mocked(indexRawTable).mockImplementation((input) => {
      const steps = input.columns.length + (input.withGeometry ? 1 : 0) + 1;
      for (let loaded = 1; loaded <= steps; loaded += 1) {
        input.onCreated?.(loaded);
      }
      return Promise.resolve();
    });
    const measured: Array<{ stage: string; loaded: number; unit: string }> = [];

    await importSelectedLayer({
      uploadId: "UPL-1",
      datasetId: "DST-1",
      detectedFormat: "json",
      tempPath: "/tmp/file.json",
      layer: {
        id: "LYR-1",
        sourceLayerKey: "roads",
        columnConfig: [
          {
            source_name: "name",
            physical_name: "name",
            pg_type: "text",
            nullable: true,
            sample_values: [],
          },
        ],
      },
      workColumns: [],
      createdPhysical: [],
      onMeasure: (measurement) => {
        measured.push({
          stage: measurement.stage,
          loaded: measurement.loaded,
          unit: measurement.unit,
        });
      },
    });

    expect(measured).toEqual([
      { stage: "reading_source:roads", loaded: 0, unit: "bytes" },
      { stage: "reading_source:roads", loaded: 0, unit: "bytes" },
      { stage: "reading_source:roads", loaded: 40, unit: "bytes" },
      { stage: "reading_source:roads", loaded: 100, unit: "bytes" },
      { stage: "reading_source:roads", loaded: 100, unit: "bytes" },
      { stage: "creating_tables:roads", loaded: 1, unit: "tables" },
      { stage: "creating_tables:roads", loaded: 2, unit: "tables" },
      { stage: "copying_raw:roads", loaded: 0, unit: "rows" },
      { stage: "copying_raw:roads", loaded: 1, unit: "rows" },
      { stage: "indexing:roads", loaded: 1, unit: "indexes" },
      { stage: "indexing:roads", loaded: 2, unit: "indexes" },
      { stage: "seeding_work:roads", loaded: 4, unit: "rows" },
      { stage: "registering:roads", loaded: 1, unit: "records" },
      { stage: "registering:roads", loaded: 2, unit: "records" },
      { stage: "registering:roads", loaded: 3, unit: "records" },
    ]);
  });

  it("fills CSV copy progress from the counted row total", async () => {
    readHeaders.mockResolvedValue(["name"]);
    headersMatch.mockReturnValue(false);
    vi.mocked(openCsvImport).mockResolvedValue({
      columns: ["name"],
      rows: (async function* () {
        await Promise.resolve();
        yield { name: "a" };
      })(),
    });
    vi.mocked(countCsvDataRows).mockResolvedValue(10);
    vi.mocked(loadRawRows).mockImplementation((input) => {
      input.onLoaded?.(4);
      return Promise.resolve();
    });
    const measured: Array<{
      stage: string;
      loaded: number;
      total: number | null;
    }> = [];

    await importSelectedLayer({
      uploadId: "UPL-1",
      datasetId: "DST-1",
      detectedFormat: "csv",
      tempPath: "/tmp/file.csv",
      layer: {
        id: "LYR-1",
        sourceLayerKey: "roads",
        columnConfig: [
          {
            source_name: "name",
            physical_name: "name",
            pg_type: "text",
            nullable: true,
            sample_values: [],
          },
        ],
      },
      workColumns: [],
      createdPhysical: [],
      onMeasure: (measurement) => {
        if (measurement.stage.startsWith("copying_raw")) {
          measured.push({
            stage: measurement.stage,
            loaded: measurement.loaded,
            total: measurement.total,
          });
        }
      },
    });

    expect(measured).toEqual([
      { stage: "copying_raw:roads", loaded: 0, total: 10 },
      { stage: "copying_raw:roads", loaded: 4, total: 10 },
    ]);
  });

  it("streams CSV through openCsvImport when headers do not match COPY order", async () => {
    readHeaders.mockResolvedValue(["age", "name"]);
    headersMatch.mockReturnValue(false);
    vi.mocked(openCsvImport).mockResolvedValue({
      columns: ["name", "age"],
      rows: (async function* () {
        await Promise.resolve();
        yield { name: "Ada", age: "36" };
        yield { name: "Grace", age: "41" };
      })(),
    });
    vi.mocked(countCsvDataRows).mockResolvedValue(2);
    vi.mocked(loadRawRows).mockImplementation(async (input) => {
      expect(input.csvFilePath).toBeUndefined();
      if (!input.rows) {
        throw new Error("expected a row stream");
      }
      const rows: string[][] = [];
      for await (const row of input.rows) {
        rows.push(row);
      }
      expect(rows).toEqual([
        ["Ada", "36"],
        ["Grace", "41"],
      ]);
      input.onLoaded?.(2);
    });
    const stages: string[] = [];

    await importSelectedLayer({
      uploadId: "UPL-CSV",
      datasetId: "DST-1",
      detectedFormat: "csv",
      tempPath: "/tmp/cities.csv",
      layer: {
        id: "LYR-CSV",
        sourceLayerKey: "default",
        columnConfig: [
          {
            source_name: "name",
            physical_name: "name",
            pg_type: "text",
            nullable: true,
            sample_values: [],
          },
          {
            source_name: "age",
            physical_name: "age",
            pg_type: "bigint",
            nullable: true,
            sample_values: [],
          },
        ],
      },
      workColumns: [{ name: "notes" }],
      createdPhysical: [],
      onStage: (stage) => {
        stages.push(stage);
        return Promise.resolve();
      },
    });

    expect(openCsvImport).toHaveBeenCalledWith("/tmp/cities.csv", {
      onBytes: expect.any(Function),
    });
    expect(countCsvDataRows).toHaveBeenCalledWith("/tmp/cities.csv");
    expect(stages).toEqual([
      "reading_source:default",
      "creating_tables:default",
      "copying_raw:default",
      "indexing:default",
      "seeding_work:default",
      "registering:default",
    ]);
    expect(updateLayerImportResult).toHaveBeenCalledWith("LYR-CSV", {
      importedRows: 4,
    });
    expect(updateLayerImportResult).toHaveBeenCalledWith(
      "LYR-CSV",
      expect.objectContaining({
        rawPhysicalId: "REG-1",
        enrichmentPhysicalId: "REG-2",
        importedRows: 4,
        skippedRows: 0,
        failedRows: 0,
      }),
    );
  });

  it("streams matching CSV headers via csvFilePath without openCsvImport", async () => {
    readHeaders.mockResolvedValue(["name", "age"]);
    headersMatch.mockReturnValue(true);
    vi.mocked(countCsvDataRows).mockResolvedValue(2);

    await importSelectedLayer({
      uploadId: "UPL-CSV",
      datasetId: "DST-1",
      detectedFormat: "csv",
      tempPath: "/tmp/cities.csv",
      layer: {
        id: "LYR-CSV",
        sourceLayerKey: "default",
        columnConfig: [
          {
            source_name: "name",
            physical_name: "name",
            pg_type: "text",
            nullable: true,
            sample_values: [],
          },
          {
            source_name: "age",
            physical_name: "age",
            pg_type: "bigint",
            nullable: true,
            sample_values: [],
          },
        ],
      },
      workColumns: [],
      createdPhysical: [],
    });

    expect(openCsvImport).not.toHaveBeenCalled();
    expect(loadRawRows).toHaveBeenCalledWith(
      expect.objectContaining({
        csvFilePath: "/tmp/cities.csv",
        rows: undefined,
        sourceColumns: ["name", "age"],
      }),
    );
  });
});
