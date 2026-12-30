"use client";

import { useEffect, useState } from "react";

import { copy } from "@/shared/copy";
import {
  answerStructureConfirm,
  subscribeStructureConfirm,
} from "@/shared/lib/structure-confirm";
import { ConfirmDialog } from "@/shared/ui/confirm-dialog";

/** Mount once: shows the "catalog has datasets" warning requested by `withStructureConfirm`. */
export function StructureConfirmHost() {
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => subscribeStructureConfirm(setIsOpen), []);

  return (
    <ConfirmDialog
      confirmLabel={copy.common.structureConfirm.confirm}
      description={copy.common.structureConfirm.description}
      onConfirm={() => answerStructureConfirm(true)}
      onOpenChange={(open) => {
        if (!open) answerStructureConfirm(false);
      }}
      open={isOpen}
      title={copy.common.structureConfirm.title}
    />
  );
}
