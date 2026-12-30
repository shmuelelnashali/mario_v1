"use client";

import { useQuery } from "@tanstack/react-query";

import { fetchFileServiceSources } from "../api/file-service";

/** The file services the server has configured. */
export function useFileServiceSources(enabled = true) {
  return useQuery({
    queryKey: ["file-service", "sources"],
    queryFn: fetchFileServiceSources,
    enabled,
    retry: false,
  });
}
