"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { ValueForm } from "./value-form";
import {
  invalidateStandardOnStale,
  standardErrorMessage,
  useCreateFieldValue,
  useDeleteFieldValue,
  useFieldValues,
  usePatchFieldValue,
  type TableFieldValue,
} from "@/entities/standard";
import { copy } from "@/shared/copy";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import { ConfirmDialog } from "@/shared/ui/confirm-dialog";

const valuesCopy = copy.standard.editor.values;

type Scope = { catalogId: string; fieldId: string };

function ValueRow({
  scope,
  value,
  isEditable,
}: {
  scope: Scope;
  value: TableFieldValue;
  isEditable: boolean;
}) {
  const queryClient = useQueryClient();
  const patch = usePatchFieldValue(scope);
  const remove = useDeleteFieldValue(scope);
  const [isEditing, setIsEditing] = useState(false);
  const [isRemoving, setIsRemoving] = useState(false);
  const [rowError, setRowError] = useState<string | null>(null);

  async function toggleStatus() {
    setRowError(null);
    try {
      await patch.mutateAsync({
        valueId: value.id,
        rowVersion: value.row_version,
        body: { status: value.status === "active" ? "retired" : "active" },
      });
    } catch (error) {
      setRowError(standardErrorMessage(error));
      invalidateStandardOnStale(queryClient, error, scope.catalogId);
    }
  }

  if (isEditing) {
    return (
      <li className="rounded-lg border p-3">
        <ValueForm
          catalogId={scope.catalogId}
          initial={{ code: value.code, label_he: value.label_he }}
          onCancel={() => setIsEditing(false)}
          onDone={() => setIsEditing(false)}
          onSubmit={(values) =>
            patch.mutateAsync({
              valueId: value.id,
              rowVersion: value.row_version,
              body: values,
            })
          }
          pendingLabel={copy.common.saving}
          submitLabel={valuesCopy.save}
        />
      </li>
    );
  }

  return (
    <li className="flex flex-col gap-2 rounded-lg border p-3 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="flex min-w-0 items-center gap-2">
          <code className="bg-muted rounded-md px-1.5 py-0.5 text-xs" dir="ltr">
            {value.code}
          </code>
          <span className="font-medium">{value.label_he}</span>
          <Badge variant={value.status === "active" ? "secondary" : "outline"}>
            {valuesCopy.status[value.status]}
          </Badge>
        </span>
        {isEditable ? (
          <span className="flex gap-1">
            <Button
              onClick={() => setIsEditing(true)}
              size="sm"
              type="button"
              variant="ghost"
            >
              {valuesCopy.edit}
            </Button>
            <Button
              onClick={() => void toggleStatus()}
              size="sm"
              type="button"
              variant="ghost"
            >
              {value.status === "active"
                ? valuesCopy.retire
                : valuesCopy.activate}
            </Button>
            <Button
              onClick={() => {
                remove.reset();
                setIsRemoving(true);
              }}
              size="sm"
              type="button"
              variant="ghost"
            >
              {valuesCopy.remove}
            </Button>
          </span>
        ) : null}
      </div>
      {rowError ? (
        <p className="text-destructive text-xs" role="alert">
          {rowError}
        </p>
      ) : null}
      <ConfirmDialog
        confirmLabel={valuesCopy.remove}
        description={valuesCopy.removeConfirmDescription}
        errorMessage={remove.error ? standardErrorMessage(remove.error) : null}
        isPending={remove.isPending}
        onConfirm={() =>
          remove.mutate(
            { valueId: value.id, rowVersion: value.row_version },
            {
              onSuccess: () => setIsRemoving(false),
              onError: (error) =>
                invalidateStandardOnStale(queryClient, error, scope.catalogId),
            },
          )
        }
        onOpenChange={setIsRemoving}
        open={isRemoving}
        title={valuesCopy.removeConfirmTitle}
      />
    </li>
  );
}

type ValuesEditorProps = Scope & { isEditable: boolean };

/** The field's value list: add, rename, retire / reactivate, delete (draft only). */
export function ValuesEditor({ isEditable, ...scope }: ValuesEditorProps) {
  const values = useFieldValues(scope);
  const create = useCreateFieldValue(scope);

  return (
    <section aria-label={valuesCopy.title} className="flex flex-col gap-3">
      <h4 className="text-sm font-medium">{valuesCopy.title}</h4>
      {values.error ? (
        <p className="text-destructive text-sm" role="alert">
          {standardErrorMessage(values.error)}
        </p>
      ) : (values.data ?? []).length === 0 ? (
        <p className="text-muted-foreground text-sm">{valuesCopy.empty}</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {(values.data ?? []).map((value) => (
            <ValueRow
              isEditable={isEditable}
              key={value.id}
              scope={scope}
              value={value}
            />
          ))}
        </ul>
      )}
      {isEditable ? (
        <ValueForm
          catalogId={scope.catalogId}
          onDone={() => undefined}
          onSubmit={(body) => create.mutateAsync(body)}
          pendingLabel={valuesCopy.adding}
          submitLabel={valuesCopy.add}
        />
      ) : null}
    </section>
  );
}
