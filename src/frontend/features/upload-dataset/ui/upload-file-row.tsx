"use client";

import { copy } from "@/shared/copy";
import { Button } from "@/shared/ui/button";

import { uploadFileSizeLabel } from "../lib/file-metadata";
import type { UploadBatchItem } from "../model/upload-batch";

type UploadFileRowProps = {
  item: UploadBatchItem;
  onRemoveAction?: (id: string) => void;
};

export function UploadFileRow({ item, onRemoveAction }: UploadFileRowProps) {
  const removeLabel = `${copy.upload.removeFile}: ${item.name}`;

  return (
    <li className="border-border/80 flex items-center gap-3 rounded-lg border px-3 py-2">
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium">{item.name}</p>
        <p className="text-muted-foreground text-xs" dir="ltr">
          {uploadFileSizeLabel(item.sizeBytes)}
          {item.extensionLabel ? ` · ${item.extensionLabel}` : ""}
        </p>
        {!item.supported ? (
          <p className="text-destructive text-xs">
            {copy.upload.unsupportedInList}
          </p>
        ) : null}
        {item.error ? (
          <p className="text-destructive text-xs">{item.error}</p>
        ) : null}
      </div>
      {onRemoveAction ? (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          aria-label={removeLabel}
          onClick={() => {
            onRemoveAction(item.id);
          }}
        >
          {copy.upload.removeFile}
        </Button>
      ) : null}
    </li>
  );
}
