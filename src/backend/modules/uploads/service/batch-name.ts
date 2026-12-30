import "server-only";

/** Display name for an upload batch: the first file, plus the count when needed. */
export function uploadBatchName(
  firstFileName: string,
  fileCount: number,
): string {
  if (fileCount <= 1) {
    return firstFileName;
  }
  return `${firstFileName} (${fileCount})`;
}
