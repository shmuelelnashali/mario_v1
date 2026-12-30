"use client";

import { useState } from "react";

import {
  StandardApiError,
  standardErrorMessage,
  type FieldTypesOptions,
} from "@/entities/standard";
import { copy } from "@/shared/copy";
import { Button } from "@/shared/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/shared/ui/dialog";

const changeCopy = copy.standard.editor.typeChange;
const INVALID_CODE = /^Invalid code: (.*)$/;
const LINK_KINDS = ["field_rules"] as const;

type DataType = FieldTypesOptions["data_types"][number];

type ChangeTypeDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  from: DataType;
  to: DataType;
  catalog: FieldTypesOptions | undefined;
  /** Saves the change; rejects with the server problem (422 lists invalid codes). */
  onConfirm: () => Promise<unknown>;
};

/** Value codes the server reports as invalid for the new type (`Invalid code: X`). */
function invalidCodesFrom(error: unknown): string[] {
  if (!(error instanceof StandardApiError)) {
    return [];
  }
  return error.fieldErrors.flatMap((item) => {
    const match = INVALID_CODE.exec(item.message);
    return match?.[1] ? [match[1]] : [];
  });
}

/** Kinds of field rules the server reports as no longer fitting the new type. */
function incompatibleKindsFrom(error: unknown): string[] {
  if (!(error instanceof StandardApiError)) {
    return [];
  }
  const kinds = error.fieldErrors.flatMap((item) => {
    const kind = LINK_KINDS.find((candidate) =>
      item.path.startsWith(`${candidate}.`),
    );
    return kind ? [changeCopy.linkKinds[kind]] : [];
  });
  return [...new Set(kinds)];
}

/** Confirms a type change, explains its consequences and lists codes that no longer fit. */
export function ChangeTypeDialog({
  open,
  onOpenChange,
  from,
  to,
  catalog,
  onConfirm,
}: ChangeTypeDialogProps) {
  const [isPending, setIsPending] = useState(false);
  const [failure, setFailure] = useState<unknown>(null);
  const castKind = catalog?.cast_matrix[from]?.[to];
  const invalidCodes = invalidCodesFrom(failure);
  const incompatibleKinds = incompatibleKindsFrom(failure);

  async function confirm() {
    setIsPending(true);
    setFailure(null);
    try {
      await onConfirm();
      onOpenChange(false);
    } catch (error) {
      setFailure(error);
    } finally {
      setIsPending(false);
    }
  }

  return (
    <Dialog
      onOpenChange={(next) => {
        if (next) setFailure(null);
        onOpenChange(next);
      }}
      open={open}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{changeCopy.title}</DialogTitle>
          <DialogDescription>{changeCopy.description}</DialogDescription>
        </DialogHeader>
        <ul className="list-disc space-y-1 ps-5 text-sm">
          <li>{changeCopy.treeKept}</li>
          <li>{changeCopy.codesMustFit}</li>
          <li>{changeCopy.ruleLinks}</li>
          <li>{changeCopy.datasetsAffected}</li>
        </ul>
        {castKind && from !== to ? (
          <p className="text-sm">
            {changeCopy.cast}: {copy.standard.editor.dataTypes[from]} →{" "}
            {copy.standard.editor.dataTypes[to]} —{" "}
            <strong>{changeCopy.castKinds[castKind]}</strong>
          </p>
        ) : null}
        {invalidCodes.length > 0 ? (
          <div role="alert" className="text-destructive text-sm">
            <p>{changeCopy.invalidCodes}</p>
            <ul className="list-disc ps-5" dir="ltr">
              {invalidCodes.map((code) => (
                <li key={code}>{code}</li>
              ))}
            </ul>
          </div>
        ) : incompatibleKinds.length > 0 ? (
          <div role="alert" className="text-destructive text-sm">
            <p>{changeCopy.incompatibleLinks}</p>
            <ul className="list-disc ps-5">
              {incompatibleKinds.map((kind) => (
                <li key={kind}>{kind}</li>
              ))}
            </ul>
          </div>
        ) : failure ? (
          <p className="text-destructive text-sm" role="alert">
            {standardErrorMessage(failure)}
          </p>
        ) : null}
        <DialogFooter>
          <Button
            onClick={() => onOpenChange(false)}
            type="button"
            variant="outline"
          >
            {changeCopy.cancel}
          </Button>
          <Button
            disabled={isPending}
            onClick={() => void confirm()}
            type="button"
          >
            {isPending ? changeCopy.pending : changeCopy.confirm}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
