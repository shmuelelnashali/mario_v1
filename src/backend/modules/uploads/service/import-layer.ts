import "server-only";

import { stat } from "node:fs/promises";

import { createSystemId } from "@/core/ids";
import {
  countStagingRows,
  createRawAndEnrichmentTables,
  indexRawTable,
  indexStepCount,
  loadRawRows,
  seedEnrichmentRows,
} from "@/core/physical";
import {
  setDatasetRawColumns,
  type DatasetDto,
} from "@/modules/datasets/public";

import type { DetectedFormat } from "./parsers";
import { countCsvDataRows } from "./parsers/csv";
import { isGeometrySourceColumn } from "./parsers/geojson";
import * as repo from "../repository";
import {
  openImportForCopy,
  projectSourceRows,
  type ColumnConfig,
  type RowIterable,
} from "./import-layer-open";

export async function importSelectedLayer(input: {
  uploadId: string;
  datasetId: string;
  detectedFormat: DetectedFormat;
  tempPath: string;
  layer: {
    id: string;
    sourceLayerKey: string;
    columnConfig: ColumnConfig | null;
  };
  workColumns: DatasetDto["work_columns"];
  createdPhysical: string[];
  onStage?: (stage: string) => Promise<void>;
  onMeasure?: (measurement: LayerMeasurement) => void;
}): Promise<void> {
  const report = async (stage: string) => {
    await input.onStage?.(stage);
  };
  const layerKey = input.layer.sourceLayerKey;
  const copyStage = `copying_raw:${layerKey}`;

  const readStage = `reading_source:${layerKey}`;
  await report(readStage);
  const fileSize = (await stat(input.tempPath)).size;
  if (fileSize > 0) {
    measure(input, {
      stage: readStage,
      loaded: 0,
      total: fileSize,
      unit: "bytes",
    });
  }
  const configuredSourceNames =
    input.layer.columnConfig?.map((column) => column.source_name) ?? undefined;
  const opened = await openImportForCopy({
    detectedFormat: input.detectedFormat,
    tempPath: input.tempPath,
    layerKey,
    sourceColumns: configuredSourceNames,
    columnConfig: input.layer.columnConfig,
    onBytes: (loaded, total) => {
      measure(input, {
        stage: readStage,
        loaded,
        total,
        unit: "bytes",
      });
    },
  });
  if (fileSize > 0) {
    measure(input, {
      stage: readStage,
      loaded: fileSize,
      total: fileSize,
      unit: "bytes",
    });
  }
  const columnConfig = opened.columnConfig;
  const geometrySource = columnConfig.find((column) =>
    isGeometrySourceColumn(column.source_name),
  );
  const rawColumns = columnConfig
    .filter((column) => column !== geometrySource)
    .map((column) => ({
      physicalName: column.physical_name,
      pgType: column.pg_type,
      nullable: column.nullable,
    }));
  // Work cells are canonical text; each row's target table enforces the type.
  const enrichmentColumns = input.workColumns.map((column) => ({
    physicalName: column.name,
    pgType: "text",
    nullable: true,
  }));

  const createStage = `creating_tables:${layerKey}`;
  await report(createStage);
  const pair = await createRawAndEnrichmentTables({
    suffix: createSystemId("TBL").replaceAll("-", "").slice(-16),
    rawColumns,
    enrichmentColumns,
    withGeometry: geometrySource !== undefined,
    onCreated: (loaded) => {
      measure(input, {
        stage: createStage,
        loaded,
        total: 2,
        unit: "tables",
      });
    },
  });
  input.createdPhysical.push(pair.rawPhysicalName, pair.enrichmentPhysicalName);

  await report(copyStage);
  const copyTotal = await copyRowTotal({
    rows: opened.rows,
    rowCount: opened.rowCount,
    detectedFormat: input.detectedFormat,
    tempPath: input.tempPath,
  });
  measure(input, {
    stage: copyStage,
    loaded: 0,
    total: copyTotal,
    unit: "rows",
  });
  const projectedRows =
    opened.csvFilePath || !opened.rows
      ? undefined
      : projectSourceRows(
          opened.rows,
          columnConfig.map((column) => column.source_name),
        );
  await loadRawRows({
    physicalName: pair.rawPhysicalName,
    sourceColumns: columnConfig.map((column) => column.physical_name),
    columns: rawColumns,
    geometryColumn: geometrySource?.physical_name,
    csvFilePath: opened.csvFilePath,
    rows: projectedRows,
    onLoaded: (loaded) => {
      measure(input, {
        stage: copyStage,
        loaded,
        total: copyTotal,
        unit: "rows",
      });
    },
  });
  const importedRows = await countStagingRows(pair.rawPhysicalName);
  await repo.updateLayerImportResult(input.layer.id, { importedRows });
  const indexStage = `indexing:${layerKey}`;
  const indexTotal = indexStepCount(
    rawColumns.length,
    geometrySource !== undefined,
  );
  await report(indexStage);
  await indexRawTable({
    physicalName: pair.rawPhysicalName,
    columns: rawColumns,
    withGeometry: geometrySource !== undefined,
    onCreated: (loaded) => {
      measure(input, {
        stage: indexStage,
        loaded,
        total: indexTotal,
        unit: "indexes",
      });
    },
  });
  const seedStage = `seeding_work:${layerKey}`;
  await report(seedStage);
  await seedEnrichmentRows({
    rawPhysicalName: pair.rawPhysicalName,
    enrichmentPhysicalName: pair.enrichmentPhysicalName,
    refIdPrefix: input.datasetId,
    onSeeded:
      importedRows > 0
        ? (loaded) => {
            measure(input, {
              stage: seedStage,
              loaded,
              total: importedRows,
              unit: "rows",
            });
          }
        : undefined,
  });

  await setDatasetRawColumns(
    input.datasetId,
    columnConfig
      .filter((column) => column !== geometrySource)
      .map((column) => ({
        source_name: column.source_name,
        physical_name: column.physical_name,
        pg_type: column.pg_type,
      })),
  );

  const registerStage = `registering:${layerKey}`;
  await report(registerStage);
  await repo.insertPhysicalRegistry({
    id: pair.rawRegistryId,
    datasetId: input.datasetId,
    kind: "raw",
    physicalName: pair.rawPhysicalName,
  });
  measure(input, {
    stage: registerStage,
    loaded: 1,
    total: 3,
    unit: "records",
  });
  await repo.insertPhysicalRegistry({
    id: pair.enrichmentRegistryId,
    datasetId: input.datasetId,
    kind: "enrichment",
    physicalName: pair.enrichmentPhysicalName,
  });
  measure(input, {
    stage: registerStage,
    loaded: 2,
    total: 3,
    unit: "records",
  });
  await repo.updateLayerImportResult(input.layer.id, {
    rawPhysicalId: pair.rawRegistryId,
    enrichmentPhysicalId: pair.enrichmentRegistryId,
    importedRows,
    skippedRows: 0,
    failedRows: 0,
  });
  measure(input, {
    stage: registerStage,
    loaded: 3,
    total: 3,
    unit: "records",
  });
}

type LayerMeasurement = {
  stage: string;
  loaded: number;
  total: number | null;
  unit: "rows" | "bytes" | "indexes" | "tables" | "records";
};

async function copyRowTotal(input: {
  rows?: RowIterable;
  rowCount: number | null;
  detectedFormat: DetectedFormat;
  tempPath: string;
}): Promise<number | null> {
  const known =
    input.rowCount ?? (Array.isArray(input.rows) ? input.rows.length : null);
  const counted =
    known === null && input.detectedFormat === "csv"
      ? await countCsvDataRows(input.tempPath)
      : known;
  if (counted === null || counted <= 0) {
    return null;
  }
  return counted;
}

function measure(
  input: { onMeasure?: (measurement: LayerMeasurement) => void },
  measurement: LayerMeasurement,
): void {
  if (measurement.total !== null && measurement.total <= 0) {
    return;
  }
  input.onMeasure?.(measurement);
}
