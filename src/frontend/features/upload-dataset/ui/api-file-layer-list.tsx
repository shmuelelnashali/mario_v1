"use client";

import { Fragment } from "react";

import { copy } from "@/shared/copy";
import { Badge } from "@/shared/ui/badge";
import { Checkbox } from "@/shared/ui/checkbox";

import {
  fileMetadataParts,
  layerMetadataParts,
} from "../lib/file-service-metadata";
import type { FileServiceItem } from "../model/types";

type ApiFileLayerListProps = {
  items: FileServiceItem[];
  isLoading: boolean;
  error: Error | null;
  disabled: boolean;
  isLayerSelectedAction: (fileId: string, layerName: string) => boolean;
  onToggleLayerAction: (fileId: string, layerName: string) => void;
};

function FilesStatus({
  isLoading,
  error,
  isEmpty,
}: {
  isLoading: boolean;
  error: Error | null;
  isEmpty: boolean;
}) {
  if (isLoading) {
    return (
      <p className="text-muted-foreground text-sm" role="status">
        {copy.upload.apiFilesLoading}
      </p>
    );
  }
  if (error) {
    return (
      <p className="text-destructive text-sm" role="alert">
        {error.message || copy.upload.apiFilesFailed}
      </p>
    );
  }
  if (isEmpty) {
    return (
      <p className="text-muted-foreground text-sm" role="status">
        {copy.upload.apiNoFiles}
      </p>
    );
  }
  return null;
}

/** Each part is isolated so sizes like "960.0 KB" keep their order in RTL. */
function MetadataLine({ parts }: { parts: string[] }) {
  if (parts.length === 0) {
    return null;
  }
  return (
    <span className="text-muted-foreground flex flex-wrap gap-x-1.5 text-xs">
      {parts.map((part, index) => (
        <Fragment key={part}>
          {index > 0 ? <span aria-hidden="true">·</span> : null}
          <bdi>{part}</bdi>
        </Fragment>
      ))}
    </span>
  );
}

export function ApiFileLayerList({
  items,
  isLoading,
  error,
  disabled,
  isLayerSelectedAction,
  onToggleLayerAction,
}: ApiFileLayerListProps) {
  const hasFiles = items.some((item) => item.files.length > 0);
  const isEmpty = !isLoading && !error && !hasFiles;
  return (
    <section
      className="flex flex-col gap-3"
      aria-label={copy.upload.apiFilesTitle}
    >
      <p className="font-medium">{copy.upload.apiFilesTitle}</p>
      <FilesStatus isLoading={isLoading} error={error} isEmpty={isEmpty} />
      {hasFiles ? (
        <p className="text-muted-foreground text-sm">
          {copy.upload.apiSelectLayers}
        </p>
      ) : null}
      {items.map((item) => (
        <section key={item.item_id} className="flex flex-col gap-2">
          <p className="text-sm font-medium">
            {copy.upload.apiItem} <bdi>{item.item_id}</bdi>
          </p>
          {item.files.map((file) => (
            <fieldset
              key={file.file_id}
              className="border-input flex flex-col gap-2 rounded-md border p-3"
            >
              <legend className="px-1 text-sm font-medium">
                {file.file_name ?? file.file_id}
              </legend>
              <MetadataLine parts={fileMetadataParts(file)} />
              {file.layers.map((layer) => (
                <label
                  key={layer.layer_name}
                  className="flex items-center gap-2 text-sm"
                >
                  <Checkbox
                    aria-label={`${file.file_name ?? file.file_id} / ${layer.layer_name}`}
                    checked={isLayerSelectedAction(
                      file.file_id,
                      layer.layer_name,
                    )}
                    disabled={disabled}
                    onCheckedChange={() => {
                      onToggleLayerAction(file.file_id, layer.layer_name);
                    }}
                  />
                  <span>{layer.layer_name}</span>
                  <Badge variant="secondary">
                    {`${copy.upload.apiGroup} ${layer.group_id}`}
                  </Badge>
                  <MetadataLine parts={layerMetadataParts(layer)} />
                </label>
              ))}
            </fieldset>
          ))}
        </section>
      ))}
    </section>
  );
}
