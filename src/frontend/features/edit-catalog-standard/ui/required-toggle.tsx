"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import {
  findRequiredLink,
  findRequiredRule,
  invalidateStandardOnStale,
  rulesErrorMessage,
  useCreateFieldRule,
  useCreateRule,
  useDeleteFieldRule,
  useFieldRules,
  usePatchFieldRule,
  useRules,
  type FieldRule,
  type Rule,
  type TableField,
} from "@/entities/standard";
import { copy } from "@/shared/copy";
import { Label } from "@/shared/ui/label";
import { NativeSelect } from "@/shared/ui/native-select";
import { Switch } from "@/shared/ui/switch";

const requiredCopy = copy.standard.required;

type RequiredToggleProps = {
  catalogId: string;
  field: TableField;
  isEditable: boolean;
};

export function RequiredToggle({
  catalogId,
  field,
  isEditable,
}: RequiredToggleProps) {
  const queryClient = useQueryClient();
  const rules = useRules();
  const links = useFieldRules(catalogId);
  const createRule = useCreateRule();
  const createLink = useCreateFieldRule({ catalogId });
  const patchLink = usePatchFieldRule({ catalogId });
  const deleteLink = useDeleteFieldRule({ catalogId });
  const [error, setError] = useState<string | null>(null);
  const [isPending, setIsPending] = useState(false);

  const required = findRequiredLink({
    links: links.data ?? [],
    rules: rules.data ?? [],
    tableFieldId: field.id,
  });
  const isLocked = !isEditable || field.is_id;
  const isBusy = isPending || createRule.isPending;

  async function run(action: () => Promise<void>) {
    setError(null);
    setIsPending(true);
    try {
      await action();
    } catch (err) {
      invalidateStandardOnStale(queryClient, err, catalogId);
      setError(rulesErrorMessage(err));
    } finally {
      setIsPending(false);
    }
  }

  /** The shared required rule; the server returns the existing one if it was created meanwhile. */
  async function requiredRuleId(): Promise<string> {
    const existing = findRequiredRule(rules.data ?? []);
    if (existing) return existing.id;
    const created: Rule = await createRule.mutateAsync({
      name: requiredCopy.label,
      action: "check",
      type: "required",
    });
    return created.id;
  }

  async function onToggle(isChecked: boolean) {
    await run(async () => {
      if (isChecked) {
        await createLink.mutateAsync({
          table_field_id: field.id,
          action: "check",
          rule_id: await requiredRuleId(),
          severity: "error",
        });
      } else if (required) {
        await deleteLink.mutateAsync({ id: required.link.id });
      }
    });
  }

  async function onSeverity(link: FieldRule, severity: "error" | "warning") {
    await run(async () => {
      await patchLink.mutateAsync({
        id: link.id,
        body: { severity },
        rowVersion: link.row_version,
      });
    });
  }

  return (
    <div className="flex flex-col gap-2 rounded-lg border p-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Switch
            checked={required !== null}
            disabled={isLocked || isBusy}
            id={`required-${field.id}`}
            onCheckedChange={(checked) => void onToggle(checked)}
          />
          <Label htmlFor={`required-${field.id}`}>{requiredCopy.label}</Label>
        </div>
        {required ? (
          <div className="flex items-center gap-2">
            <Label htmlFor={`severity-${field.id}`}>
              {requiredCopy.severity}
            </Label>
            <NativeSelect
              className="w-auto"
              disabled={isLocked || isBusy}
              id={`severity-${field.id}`}
              onChange={(event) =>
                void onSeverity(
                  required.link,
                  event.target.value as "error" | "warning",
                )
              }
              value={required.link.severity ?? "error"}
            >
              <option value="error">{requiredCopy.severityError}</option>
              <option value="warning">{requiredCopy.severityWarning}</option>
            </NativeSelect>
          </div>
        ) : null}
      </div>
      <p className="text-muted-foreground text-xs">{requiredCopy.hint}</p>
      {error ? (
        <p className="text-destructive text-sm" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
