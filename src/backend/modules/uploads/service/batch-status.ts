import "server-only";

const FAILED_STATUSES = new Set(["failed", "download_failed"]);
const DONE_STATUSES = new Set(["completed", "failed", "download_failed"]);

/** One status for a batch of files: completed, failed, or still in progress. */
export function uploadBatchStatus(statuses: readonly string[]): string {
  if (statuses.length === 0) {
    return "uploaded";
  }
  if (statuses.every((status) => status === "completed")) {
    return "completed";
  }
  if (
    statuses.some((status) => FAILED_STATUSES.has(status)) &&
    statuses.every((status) => DONE_STATUSES.has(status))
  ) {
    return "failed";
  }
  return "in_progress";
}
