"use client";

import { useEffect } from "react";

import { useRunProgress } from "@/entities/run";

import type { UploadBatchItem } from "../model/upload-batch";
import { UploadFileProgressRow } from "./upload-file-progress-row";

type UploadFileRunTrackerProps = {
  item: UploadBatchItem;
  onSettledAction: (
    itemId: string,
    status: string,
    errorMessage: string | null,
  ) => void;
};

export function UploadFileRunTracker({
  item,
  onSettledAction,
}: UploadFileRunTrackerProps) {
  const progress = useRunProgress(item.runId);

  useEffect(() => {
    if (progress.status === "completed" || progress.status === "failed") {
      onSettledAction(item.id, progress.status, progress.errorMessage);
    }
  }, [item.id, onSettledAction, progress.errorMessage, progress.status]);

  return (
    <UploadFileProgressRow
      item={item}
      runStatus={progress.status}
      runProgress={progress.progress}
    />
  );
}
