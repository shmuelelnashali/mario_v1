import "server-only";

import { open, readFile } from "node:fs/promises";

import { ValidationError } from "@/core/errors";

import type { DetectedFormat } from "./types";

const EXTENSION_FORMATS: Array<{
  test: (name: string) => boolean;
  format: DetectedFormat;
}> = [
  {
    test: (name) => name.endsWith(".csv") || name.endsWith(".tsv"),
    format: "csv",
  },
  {
    test: (name) => name.endsWith(".geojson") || name.endsWith(".json"),
    format: "json",
  },
  {
    test: (name) => name.endsWith(".xlsx") || name.endsWith(".xls"),
    format: "xlsx",
  },
  { test: (name) => name.endsWith(".shp"), format: "shp" },
  {
    test: (name) => name.endsWith(".gdb") || name.includes(".gdb"),
    format: "gdb",
  },
];

function formatFromExtension(fileName: string): DetectedFormat | null {
  const lower = fileName.toLowerCase();
  if (lower.endsWith(".zip")) {
    return lower.includes(".gdb") || lower.endsWith(".gdb.zip") ? "gdb" : null;
  }
  for (const entry of EXTENSION_FORMATS) {
    if (entry.test(lower)) {
      return entry.format;
    }
  }
  return null;
}

async function readFileHead(
  filePath: string,
  maxBytes: number,
): Promise<Buffer> {
  const handle = await open(filePath, "r");
  try {
    const buf = Buffer.alloc(maxBytes);
    const { bytesRead } = await handle.read(buf, 0, maxBytes, 0);
    return buf.subarray(0, bytesRead);
  } finally {
    await handle.close();
  }
}

function isZipMagic(head: Buffer): boolean {
  return (
    head.length >= 4 &&
    head[0] === 0x50 &&
    head[1] === 0x4b &&
    (head[2] === 0x03 || head[2] === 0x05 || head[2] === 0x07) &&
    (head[3] === 0x04 || head[3] === 0x06 || head[3] === 0x08)
  );
}

function detectZipKind(asText: string): DetectedFormat | "unknown" {
  if (
    asText.includes("[Content_Types].xml") ||
    asText.includes("xl/workbook")
  ) {
    return "xlsx";
  }
  if (asText.includes(".shp") || asText.includes(".dbf")) {
    return "shp";
  }
  if (asText.includes(".gdbtable") || asText.includes("a00000001")) {
    return "gdb";
  }
  return "unknown";
}

async function formatFromZipContents(
  filePath: string,
): Promise<DetectedFormat> {
  const bytes = await readFileHead(filePath, 2_000_000);
  const asText = bytes.toString("binary");
  const kind = detectZipKind(asText);
  if (kind === "xlsx") {
    return "xlsx";
  }
  if (kind === "gdb") {
    return "gdb";
  }
  if (kind === "shp") {
    return "shp";
  }
  throw new ValidationError(
    "Unsupported ZIP archive. Upload CSV, JSON, XLSX, SHP, or GDB.",
  );
}

async function formatFromContent(filePath: string): Promise<DetectedFormat> {
  const head = await readFile(filePath, { encoding: "utf8" }).catch(() => "");
  const trimmed = head.trimStart();
  if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
    return "json";
  }
  return "csv";
}

export async function detectFormat(
  filePath: string,
  fileName: string,
): Promise<DetectedFormat> {
  const fromExt = formatFromExtension(fileName);
  const head = await readFileHead(filePath, 2_000_000);
  const isZip = isZipMagic(head);

  if (isZip) {
    if (fromExt === "xlsx") {
      return "xlsx";
    }
    if (fromExt === "gdb" || fromExt === "shp") {
      return fromExt;
    }
    return formatFromZipContents(filePath);
  }

  if (fromExt) {
    return fromExt;
  }
  if (fileName.toLowerCase().endsWith(".zip")) {
    return formatFromZipContents(filePath);
  }
  return formatFromContent(filePath);
}
