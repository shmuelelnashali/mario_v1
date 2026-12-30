import "server-only";

import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

import type { ParsedTable } from "./types";

export const SAMPLE_ROWS = 1_000;

const SAMPLE_FILE = "layer-samples.json";

export async function writeLayerSamples(
  workDir: string,
  samples: Record<string, ParsedTable>,
): Promise<void> {
  await writeFile(join(workDir, SAMPLE_FILE), JSON.stringify(samples), "utf8");
}

export async function readLayerSample(
  workDir: string,
  layerKey: string,
): Promise<ParsedTable | null> {
  try {
    const raw = await readFile(join(workDir, SAMPLE_FILE), "utf8");
    const samples = JSON.parse(raw) as Record<string, ParsedTable>;
    return samples[layerKey] ?? null;
  } catch {
    return null;
  }
}
