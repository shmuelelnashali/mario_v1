"use client";

import { useQuery } from "@tanstack/react-query";

import { fetchFileServiceMetadata } from "../api/file-service";
import type { FileServiceQueryField } from "./types";

/** Loads files and layers once a search value has been submitted. */
export function useFileServiceMetadata(
  sourceId: string,
  queryField: FileServiceQueryField,
  queryValue: string,
) {
  return useQuery({
    queryKey: ["file-service", sourceId, queryField, queryValue, "metadata"],
    queryFn: () =>
      fetchFileServiceMetadata(sourceId, { [queryField]: [queryValue] }),
    enabled: queryValue.length > 0,
    retry: false,
  });
}
