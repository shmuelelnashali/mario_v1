"use client";

import type { ViewQueryChange } from "../model/view-query-changes";
import { copy } from "@/shared/copy";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/shared/ui/alert-dialog";

const formCopy = copy.catalogs.views.form;

type ViewQueryChangesDialogProps = {
  changes: readonly ViewQueryChange[];
  isSaving: boolean;
  onConfirm: () => void;
  onCancel: () => void;
};

export function ViewQueryChangesDialog({
  changes,
  isSaving,
  onConfirm,
  onCancel,
}: ViewQueryChangesDialogProps) {
  return (
    <AlertDialog
      onOpenChange={() => {
        if (!isSaving) {
          onCancel();
        }
      }}
      open
    >
      <AlertDialogContent className="data-[size=default]:sm:max-w-2xl">
        <AlertDialogHeader>
          <AlertDialogTitle>{formCopy.changesTitle}</AlertDialogTitle>
          <AlertDialogDescription>
            {formCopy.changesDescription}
          </AlertDialogDescription>
        </AlertDialogHeader>
        {changes.length === 0 ? (
          <p className="text-sm">{formCopy.changesEmpty}</p>
        ) : (
          <ul
            aria-label={formCopy.changesList}
            className="focus-visible:ring-ring flex max-h-96 flex-col gap-3 overflow-y-auto rounded-lg outline-hidden focus-visible:ring-2"
            tabIndex={0}
          >
            {changes.map((change) => (
              <ChangeItem change={change} key={change.label} />
            ))}
          </ul>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isSaving}>
            {copy.common.cancel}
          </AlertDialogCancel>
          <AlertDialogAction
            disabled={isSaving}
            onClick={(event) => {
              event.preventDefault();
              onConfirm();
            }}
          >
            {isSaving ? copy.common.saving : formCopy.changesConfirm}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

function ChangeItem({ change }: { change: ViewQueryChange }) {
  return (
    <li className="flex flex-col gap-2 rounded-lg border p-2 text-sm">
      <p className="font-medium">{change.label}</p>
      <dl className="grid gap-2 sm:grid-cols-2">
        <ChangeValue
          isCode={change.isCode}
          label={formCopy.changesBefore}
          value={change.before}
        />
        <ChangeValue
          isCode={change.isCode}
          label={formCopy.changesAfter}
          value={change.after}
        />
      </dl>
    </li>
  );
}

function ChangeValue({
  label,
  value,
  isCode,
}: {
  label: string;
  value: string;
  isCode: boolean;
}) {
  const isBlank = value === "";
  return (
    <div>
      <dt className="text-muted-foreground text-xs">{label}</dt>
      <dd
        className="break-words whitespace-pre-wrap"
        dir={isCode && !isBlank ? "ltr" : undefined}
      >
        {isBlank ? formCopy.changesBlank : value}
      </dd>
    </div>
  );
}
