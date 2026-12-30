import "server-only";

import { join } from "node:path";

import { ValidationError } from "@/core/errors";

import { detectFormat } from "./detect";
import { inspectCsv, parseCsvTable } from "./csv";
import { inspectJsonWithSamples, parseJsonTable } from "./json";
import { inspectXlsx, parseXlsxTable } from "./xlsx";
import { inspectShp, parseShpTable } from "./shp";
import { inspectGdb, parseGdbTable } from "./gdb";
import {
  readLayerSample,
  SAMPLE_ROWS,
  writeLayerSamples,
} from "./sample-cache";
import type { DetectedFormat, InspectResult, ParsedTable } from "./types";

export type {
  DetectedFormat,
  DiscoveredLayer,
  InspectResult,
  ParsedTable,
} from "./types";

type InspectInput = {
  filePath: string;
  fileName: string;
  workDir: string;
  onBytes?: (loaded: number, total: number) => void;
};

type FormatInspection = {
  result: InspectResult;
  samples?: Record<string, ParsedTable>;
};

export async function inspectUploadFile(
  input: InspectInput,
): Promise<InspectResult> {
  const format = await detectFormat(input.filePath, input.fileName);
  const { result, samples } = await inspectFormat(format, input);
  await writeLayerSamples(
    input.workDir,
    samples ?? (await sampleLayers(format, input, result)),
  );
  return result;
}

async function sampleLayers(
  format: DetectedFormat,
  input: InspectInput,
  result: InspectResult,
): Promise<Record<string, ParsedTable>> {
  const samples: Record<string, ParsedTable> = {};
  for (const layer of result.layers) {
    samples[layer.key] = await parseLayerTable({
      format,
      filePath: input.filePath,
      workDir: input.workDir,
      layerKey: layer.key,
      maxRows: SAMPLE_ROWS,
    });
  }
  return samples;
}

async function inspectFormat(
  format: DetectedFormat,
  input: InspectInput,
): Promise<FormatInspection> {
  const extractDir = join(input.workDir, "extract");

  switch (format) {
    case "csv":
      try {
        return {
          result: {
            format,
            layers: await inspectCsv(input.filePath),
            notes: [],
          },
        };
      } catch {
        throw new ValidationError(
          "CSV parse failed. Confirm the file is UTF-8 CSV text, not a spreadsheet archive.",
        );
      }
    case "json": {
      const { layers, samples } = await inspectJsonWithSamples(
        input.filePath,
        SAMPLE_ROWS,
        input.onBytes,
      );
      return { result: { format, layers, notes: [] }, samples };
    }
    case "xlsx":
      return {
        result: {
          format,
          layers: await inspectXlsx(input.filePath),
          notes: [],
        },
      };
    case "shp":
      return {
        result: {
          format,
          layers: await inspectShp(input.filePath, extractDir),
          notes: [],
        },
      };
    case "gdb": {
      const gdb = await inspectGdb(input.filePath, extractDir);
      return { result: { format, layers: gdb.layers, notes: gdb.notes } };
    }
    default: {
      const exhaustive: never = format;
      return exhaustive;
    }
  }
}

export async function parseLayerTable(input: {
  format: DetectedFormat;
  filePath: string;
  workDir: string;
  layerKey: string;
  maxRows?: number;
  onBytes?: (loaded: number, total: number) => void;
}): Promise<ParsedTable> {
  const extractDir = join(input.workDir, "extract");
  const maxRows = input.maxRows ?? Number.POSITIVE_INFINITY;
  switch (input.format) {
    case "csv":
      return parseCsvTable(input.filePath, maxRows);
    case "json":
      return parseJsonTable(input.filePath, input.layerKey, {
        maxRows,
        onBytes: input.onBytes,
      });
    case "xlsx":
      return parseXlsxTable(input.filePath, input.layerKey, maxRows);
    case "shp":
      return parseShpTable(input.filePath, extractDir, maxRows);
    case "gdb":
      return parseGdbTable({ layerKey: input.layerKey });
    default: {
      const exhaustive: never = input.format;
      return exhaustive;
    }
  }
}

export async function parseLayerSample(input: {
  format: DetectedFormat;
  filePath: string;
  workDir: string;
  layerKey: string;
  maxRows: number;
}): Promise<ParsedTable> {
  if (input.maxRows <= SAMPLE_ROWS) {
    const cached = await readLayerSample(input.workDir, input.layerKey);
    if (cached) {
      return {
        columns: cached.columns,
        rows: cached.rows.slice(0, input.maxRows),
      };
    }
  }
  return parseLayerTable(input);
}
