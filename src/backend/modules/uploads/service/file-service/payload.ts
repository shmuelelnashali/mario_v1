import "server-only";

import type { QueryFields, TimeRange } from "./types";

const DEFAULT_PAGE_SIZE = 10_000;

export type FileServicePayload = {
  fetchPaging: boolean;
  size: number;
  page?: number;
  [field: string]: unknown;
};

function definedRange(range: TimeRange | undefined): TimeRange | null {
  if (!range) {
    return null;
  }
  const picked: TimeRange = {};
  if (range.lte) {
    picked.lte = range.lte;
  }
  if (range.gt) {
    picked.gt = range.gt;
  }
  return picked.lte || picked.gt ? picked : null;
}

/**
 * Starts from `{ fetchPaging: true, size }` and adds only the non-empty
 * fields, each wrapped as `{ match: [...] }`.
 */
export function buildFileServicePayload(
  fields: QueryFields,
  size: number = DEFAULT_PAGE_SIZE,
): FileServicePayload {
  const payload: FileServicePayload = { fetchPaging: true, size };
  for (const [field, value] of Object.entries(fields)) {
    if (field === "record_collection_time" || !Array.isArray(value)) {
      continue;
    }
    const values = value.filter((entry) => entry.length > 0);
    if (values.length > 0) {
      payload[field] = { match: values };
    }
  }
  const range = definedRange(fields.record_collection_time);
  if (range) {
    payload.record_collection_time = { match: range };
  }
  return payload;
}
