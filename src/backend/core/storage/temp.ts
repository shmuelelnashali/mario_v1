import "server-only";

import { createHash } from "node:crypto";
import { createWriteStream } from "node:fs";
import { mkdir, rm, stat } from "node:fs/promises";
import { dirname, join, resolve, sep } from "node:path";
import { pipeline } from "node:stream/promises";
import type { Readable } from "node:stream";

import { loadConfig } from "../config";
import { ValidationError } from "../errors";

function assertInsideTempRoot(absolutePath: string): void {
  const root = resolve(loadConfig().uploadTempDir);
  const resolved = resolve(absolutePath);
  if (resolved !== root && !resolved.startsWith(root + sep)) {
    throw new ValidationError("Temp path escapes upload root");
  }
}

export async function ensureUploadTempRoot(): Promise<string> {
  const root = resolve(loadConfig().uploadTempDir);
  await mkdir(root, { recursive: true });
  return root;
}

export function buildUploadTempPath(
  uploadId: string,
  safeName: string,
): string {
  const root = resolve(loadConfig().uploadTempDir);
  const path = join(root, uploadId, safeName);
  assertInsideTempRoot(path);
  return path;
}

export function sanitizeUploadFileName(fileName: string): string {
  const base = fileName.split(/[/\\]/).pop() ?? "upload.bin";
  const cleaned = base.replaceAll(/[^\w.\-()+ ]/g, "_").slice(0, 180);
  return cleaned.length > 0 ? cleaned : "upload.bin";
}

export async function writeUploadTempFile(input: {
  uploadId: string;
  fileName: string;
  stream: Readable;
  maxBytes: number;
}): Promise<{ tempPath: string; sizeBytes: number; checksumSha256: string }> {
  const safeName = sanitizeUploadFileName(input.fileName);
  const tempPath = buildUploadTempPath(input.uploadId, safeName);
  await mkdir(dirname(tempPath), { recursive: true });

  const hash = createHash("sha256");
  let sizeBytes = 0;

  const counting = input.stream;
  counting.on("data", (chunk: Buffer | string) => {
    const length =
      typeof chunk === "string" ? Buffer.byteLength(chunk) : chunk.length;
    sizeBytes += length;
    if (sizeBytes > input.maxBytes) {
      counting.destroy(new ValidationError("Upload exceeds size limit"));
      return;
    }
    hash.update(chunk);
  });

  await pipeline(counting, createWriteStream(tempPath));
  assertInsideTempRoot(tempPath);
  const fileStat = await stat(tempPath);
  return {
    tempPath,
    sizeBytes: fileStat.size,
    checksumSha256: hash.digest("hex"),
  };
}

export async function removeUploadTempDir(uploadId: string): Promise<void> {
  const root = resolve(loadConfig().uploadTempDir);
  const dir = join(root, uploadId);
  assertInsideTempRoot(dir);
  await rm(dir, { recursive: true, force: true });
}

/** Prevent zip-slip when extracting archives under an upload dir. */
export function resolveSafeExtractPath(
  extractRoot: string,
  entryName: string,
): string {
  const root = resolve(extractRoot);
  assertInsideTempRoot(root);
  const target = resolve(root, entryName);
  if (target !== root && !target.startsWith(root + sep)) {
    throw new ValidationError("Archive entry path traversal blocked");
  }
  return target;
}
