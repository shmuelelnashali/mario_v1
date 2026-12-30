import "server-only";

import {
  FILE_UPLOAD_QUERY_FIELDS,
  type FileUploadQueryField,
} from "@/core/config";
import { ValidationError } from "@/core/errors";

import { resolveFileUploadSource } from "./connection";
import type { QueryFields } from "./types";

export const QUERY_FIELD_NOT_CONFIGURED =
  "Query field is not configured for this source";
export const EXACTLY_ONE_QUERY_FIELD =
  "Provide exactly one configured query field";

type SearchBody = Partial<Record<FileUploadQueryField, string[] | undefined>>;

function filledFields(
  body: SearchBody,
): Array<[FileUploadQueryField, string[]]> {
  const filled: Array<[FileUploadQueryField, string[]]> = [];
  for (const key of FILE_UPLOAD_QUERY_FIELDS) {
    const values = body[key];
    if (!values || values.length === 0) {
      continue;
    }
    filled.push([key, values]);
  }
  return filled;
}

/** Keeps the single search field this source allows; rejects any other. */
export function sourceSearchFields(
  sourceId: string,
  body: SearchBody,
): QueryFields {
  const allowed = new Set(resolveFileUploadSource(sourceId).queryFields);
  const filled = filledFields(body);
  for (const [key] of filled) {
    if (!allowed.has(key)) {
      throw new ValidationError(`${QUERY_FIELD_NOT_CONFIGURED}: ${key}`);
    }
  }
  if (filled.length !== 1) {
    throw new ValidationError(EXACTLY_ONE_QUERY_FIELD);
  }
  const chosen = filled[0];
  if (!chosen) {
    throw new ValidationError(EXACTLY_ONE_QUERY_FIELD);
  }
  return { [chosen[0]]: chosen[1] };
}
