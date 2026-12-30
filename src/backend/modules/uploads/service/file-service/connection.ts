import "server-only";

import { loadConfig, type FileUploadSource } from "@/core/config";
import { NotFoundError, ValidationError } from "@/core/errors";

import type { FileServiceConnection } from "./types";

export function listConfiguredSources(): FileUploadSource[] {
  return loadConfig().fileUploadSources;
}

export function resolveFileUploadSource(sourceId: string): FileUploadSource {
  const source = loadConfig().fileUploadSources.find(
    (entry) => entry.id === sourceId,
  );
  if (!source) {
    throw new NotFoundError(`Unknown file-upload source: ${sourceId}`);
  }
  return source;
}

export function resolveFileServiceConnection(
  sourceId: string,
): FileServiceConnection {
  const config = loadConfig();
  const source = resolveFileUploadSource(sourceId);
  const username = source.username ?? config.fileUploadUsername;
  const authorization = source.authorization ?? config.fileUploadAuthorization;
  if (!username || !authorization) {
    throw new ValidationError(
      "File-upload credentials are not configured (FILE_UPLOAD_USERNAME, FILE_UPLOAD_AUTHORIZATION)",
    );
  }
  return { baseUrl: source.baseApi, username, authorization };
}
