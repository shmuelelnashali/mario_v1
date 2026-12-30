import "server-only";

import { createWriteStream } from "node:fs";
import { mkdir } from "node:fs/promises";
import { dirname } from "node:path";
import { open as openZip, type Entry, type ZipFile } from "yauzl";

import { ValidationError } from "@/core/errors";
import { resolveSafeExtractPath } from "@/core/storage/temp";

function isDirectoryEntry(entry: Entry): boolean {
  return /\/$/.test(entry.fileName);
}

function extractEntry(input: {
  zipfile: ZipFile;
  entry: Entry;
  destDir: string;
  reject: (error: Error) => void;
}): void {
  if (isDirectoryEntry(input.entry)) {
    input.zipfile.readEntry();
    return;
  }
  const target = resolveSafeExtractPath(input.destDir, input.entry.fileName);
  input.zipfile.openReadStream(input.entry, (streamError, readStream) => {
    if (streamError || !readStream) {
      input.reject(streamError ?? new ValidationError("Zip entry read failed"));
      return;
    }
    void mkdir(dirname(target), { recursive: true }).then(() => {
      readStream
        .pipe(createWriteStream(target))
        .on("finish", () => input.zipfile.readEntry())
        .on("error", input.reject);
    });
  });
}

export async function extractZip(
  zipPath: string,
  destDir: string,
): Promise<void> {
  await mkdir(destDir, { recursive: true });
  await new Promise<void>((resolve, reject) => {
    openZip(zipPath, { lazyEntries: true }, (error, zipfile) => {
      if (error || !zipfile) {
        reject(error ?? new ValidationError("Unable to open zip"));
        return;
      }
      zipfile.readEntry();
      zipfile.on("entry", (entry: Entry) => {
        extractEntry({ zipfile, entry, destDir, reject });
      });
      zipfile.on("end", () => resolve());
      zipfile.on("error", reject);
    });
  });
}
