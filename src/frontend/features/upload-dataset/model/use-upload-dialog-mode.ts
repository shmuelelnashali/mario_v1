"use client";

import { useState } from "react";

import type { UploadDialogMode } from "./types";

type UseUploadDialogModeOptions = {
  forceManual: boolean;
};

export function useUploadDialogMode({
  forceManual,
}: UseUploadDialogModeOptions) {
  const [mode, setMode] = useState<UploadDialogMode>("choose");
  const [selectedSourceId, setSelectedSourceId] = useState<string | null>(null);

  function reset() {
    setMode("choose");
    setSelectedSourceId(null);
  }

  function selectApiSource(sourceId: string) {
    setSelectedSourceId(sourceId);
    setMode("apiForm");
  }

  return {
    mode: forceManual ? ("manual" as const) : mode,
    selectedSourceId,
    setMode,
    selectApiSource,
    reset,
  };
}
