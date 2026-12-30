"use client";

import { copy } from "@/shared/copy";

import { uploadPercent } from "../lib/upload-progress";
import type { UploadBatchItem } from "../model/upload-batch";

function statusLabel(item: UploadBatchItem, runStatus?: string): string {
  if (item.status === "failed" || runStatus === "failed") {
    return item.error ?? copy.upload.failed;
  }
  if (item.status === "completed" || runStatus === "completed") {
    return copy.upload.fileCompleted;
  }
  if (item.status === "importing") {
    return copy.upload.importingFile;
  }
  if (item.status === "inspecting") {
    return copy.upload.inspecting;
  }
  if (item.status === "downloading") {
    return copy.upload.downloadingLayer;
  }
  return copy.upload.uploading;
}

function rowPercent(item: UploadBatchItem, runProgress?: number): number {
  if (item.status === "completed") {
    return 100;
  }
  if (item.status === "importing" && typeof runProgress === "number") {
    return runProgress;
  }
  if (item.inspectProgress) {
    return uploadPercent(item.inspectProgress);
  }
  if (item.uploadProgress) {
    return uploadPercent(item.uploadProgress);
  }
  return 0;
}

type UploadFileProgressRowProps = {
  item: UploadBatchItem;
  runStatus?: string;
  runProgress?: number;
};

export function UploadFileProgressRow({
  item,
  runStatus,
  runProgress,
}: UploadFileProgressRowProps) {
  const percent = rowPercent(item, runProgress);
  const label = statusLabel(item, runStatus);

  return (
    <li className="flex w-full flex-col gap-1">
      <div className="flex items-center justify-between gap-3">
        <p className="truncate text-sm font-medium">{item.name}</p>
        <p className="text-muted-foreground shrink-0 text-xs">{label}</p>
      </div>
      <div
        className="bg-muted h-2 w-full overflow-hidden rounded-full"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        aria-label={`${item.name}: ${label}`}
        dir="ltr"
      >
        <div
          className="h-full rounded-full bg-sky-400"
          style={{ width: `${percent}%` }}
        />
      </div>
    </li>
  );
}
