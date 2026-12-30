"use client";

import { copy } from "@/shared/copy";

import type { UploadBatchItem } from "../model/upload-batch";
import { UploadFileProgressRow } from "./upload-file-progress-row";
import { UploadFileRunTracker } from "./upload-file-run-tracker";

type UploadBatchProgressProps = {
  files: readonly UploadBatchItem[];
  onSettledAction: (
    itemId: string,
    status: string,
    errorMessage: string | null,
  ) => void;
};

export function UploadBatchProgress({
  files,
  onSettledAction,
}: UploadBatchProgressProps) {
  return (
    <section
      className="flex w-full flex-col gap-3"
      aria-label={copy.upload.overallProgress}
    >
      <ul className="flex w-full flex-col gap-3">
        {files.map((item) =>
          item.status === "importing" && item.runId ? (
            <UploadFileRunTracker
              key={item.id}
              item={item}
              onSettledAction={onSettledAction}
            />
          ) : (
            <UploadFileProgressRow key={item.id} item={item} />
          ),
        )}
      </ul>
    </section>
  );
}
