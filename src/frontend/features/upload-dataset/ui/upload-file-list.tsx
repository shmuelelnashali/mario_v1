"use client";

import { copy } from "@/shared/copy";

import type { UploadBatchItem } from "../model/upload-batch";
import { UploadFileRow } from "./upload-file-row";

type UploadFileListProps = {
  files: readonly UploadBatchItem[];
  onRemoveAction?: (id: string) => void;
};

export function UploadFileList({ files, onRemoveAction }: UploadFileListProps) {
  if (files.length === 0) {
    return null;
  }

  return (
    <section className="flex w-full flex-col gap-2">
      <h3 className="text-sm font-semibold">{copy.upload.fileListTitle}</h3>
      <ul className="flex w-full flex-col gap-2">
        {files.map((item) => (
          <UploadFileRow
            key={item.id}
            item={item}
            onRemoveAction={onRemoveAction}
          />
        ))}
      </ul>
    </section>
  );
}
