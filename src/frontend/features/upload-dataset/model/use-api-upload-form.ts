"use client";

import { useState } from "react";

import {
  layerChoiceKey,
  planUploadUnits,
  selectedLayerChoices,
  toggleLayerChoice,
} from "./file-service-layer-selection";
import type {
  ApiUploadSource,
  FileServiceQueryField,
  FileServiceUploadRequest,
} from "./types";
import { useFileServiceMetadata } from "./use-file-service-metadata";

function defaultQueryField(source: ApiUploadSource): FileServiceQueryField {
  return source.query_fields[0] ?? "item_id";
}

export function useApiUploadForm(source: ApiUploadSource) {
  const [queryField, setQueryField] = useState<FileServiceQueryField>(
    defaultQueryField(source),
  );
  const [queryValue, setQueryValue] = useState("");
  const [catalogId, setCatalogId] = useState("");
  const [shownField, setShownField] = useState<FileServiceQueryField>(
    defaultQueryField(source),
  );
  const [shownValue, setShownValue] = useState("");
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [shouldUnite, setShouldUnite] = useState(false);
  const metadataQuery = useFileServiceMetadata(
    source.id,
    shownField,
    shownValue,
  );

  const items = metadataQuery.data ?? [];
  const trimmedValue = queryValue.trim();
  const canShowFiles =
    trimmedValue.length > 0 &&
    catalogId.length > 0 &&
    !metadataQuery.isFetching;

  function showFiles() {
    if (!canShowFiles) {
      return;
    }
    setSelected(new Set());
    if (queryField === shownField && trimmedValue === shownValue) {
      void metadataQuery.refetch();
      return;
    }
    setShownField(queryField);
    setShownValue(trimmedValue);
  }

  function toggleLayer(fileId: string, layerName: string) {
    setSelected((current) =>
      toggleLayerChoice(current, layerChoiceKey(fileId, layerName)),
    );
  }

  function isLayerSelected(fileId: string, layerName: string): boolean {
    return selected.has(layerChoiceKey(fileId, layerName));
  }

  const layers = selectedLayerChoices(items, selected);
  const request: FileServiceUploadRequest | null =
    catalogId && layers.length > 0
      ? {
          sourceId: source.id,
          catalogId,
          queryField: shownField,
          queryValue: shownValue,
          uniteLayers: shouldUnite,
          layers,
        }
      : null;

  return {
    queryFields: source.query_fields,
    queryField,
    setQueryField,
    queryValue,
    setQueryValue,
    catalogId,
    setCatalogId,
    shouldUnite,
    setShouldUnite,
    canShowFiles,
    showFiles,
    hasShownFiles: shownValue.length > 0,
    metadataQuery,
    items,
    toggleLayer,
    isLayerSelected,
    unitCount: planUploadUnits(layers, shouldUnite).length,
    request,
  };
}
