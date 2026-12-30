"use client";

import { useSyncExternalStore } from "react";

import { SelectionPill } from "@/features/select-dataset-rows";
import type { SelectionStore } from "@/features/select-dataset-rows";
import { SendForApprovalButton } from "@/features/approval/change-row-status";

type SelectionActionsProps = {
  datasetId: string;
  selection: SelectionStore;
  canSend: boolean;
  onSent: () => void;
};

/** Beside the enrichment grid's title: the selection, and what to do with it. */
export function SelectionActions({
  datasetId,
  selection,
  canSend,
  onSent,
}: SelectionActionsProps) {
  const { summary, saving: isSaving } = useSyncExternalStore(
    selection.subscribe,
    selection.getSnapshot,
    selection.getSnapshot,
  );
  const selected = summary?.selected ?? 0;
  return (
    <>
      <SelectionPill selection={selection} />
      {canSend && selected > 0 && !isSaving ? (
        <SendForApprovalButton
          datasetId={datasetId}
          selected={selected}
          onSent={onSent}
        />
      ) : null}
    </>
  );
}
