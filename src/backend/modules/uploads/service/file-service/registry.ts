import "server-only";

import { createFileServiceClient } from "./client";
import {
  resolveFileServiceConnection,
  resolveFileUploadSource,
} from "./connection";
import type { FileServiceClient } from "./types";

/** Builds the adapter for a configured source, chosen by its kind. */
export function createFileSourceClient(sourceId: string): FileServiceClient {
  const source = resolveFileUploadSource(sourceId);
  switch (source.kind) {
    case "file-service":
      return createFileServiceClient(resolveFileServiceConnection(sourceId));
    default: {
      const exhaustive: never = source.kind;
      throw new Error(`Unknown file-upload kind: ${String(exhaustive)}`);
    }
  }
}
