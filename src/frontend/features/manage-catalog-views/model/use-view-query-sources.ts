"use client";

import { useState } from "react";

import { useCatalogTables } from "@/entities/catalog";
import {
  useCatalogViewVersions,
  useFieldDefinitions,
  useTableFields,
} from "@/entities/standard";

type Source = {
  data: unknown;
  error: Error | null;
  isPending: boolean;
  refetch: () => Promise<unknown>;
};

function loaded<T>(data: T[] | undefined): T[] {
  return data ?? [];
}

export function useViewQuerySources(input: {
  catalogId: string;
  viewId: string | undefined;
}) {
  const { catalogId, viewId } = input;
  const tables = useCatalogTables(catalogId, { includeArchived: true });
  const tableFields = useTableFields(catalogId);
  const definitions = useFieldDefinitions();
  const versions = useCatalogViewVersions({ catalogId, viewId });
  const [isReady, setIsReady] = useState(false);
  const sources: Source[] = [tables, tableFields, definitions];
  if (viewId !== undefined) {
    sources.push({
      error: versions.error,
      refetch: versions.refetch,
      isPending: !versions.isFetchedAfterMount,
      // A stale cached history must not open the editor.
      data: isReady || !versions.isError ? versions.data : undefined,
    });
  }

  const isLoading = sources.some((source) => source.isPending);
  // Once the form is shown, a failed background refresh keeps its edits.
  const failure = sources.find((source) => source.data === undefined);
  if (!isReady && !isLoading && !failure) {
    setIsReady(true);
  }

  return {
    isLoading,
    failure,
    retry: () => {
      for (const source of sources) {
        void source.refetch();
      }
    },
    tables: loaded(tables.data),
    tableFields: loaded(tableFields.data),
    definitions: loaded(definitions.data),
    versions: loaded(versions.data),
  };
}
