"use client";

import { useState } from "react";

import {
  rulesErrorMessage,
  useCopyRule,
  useDeleteRule,
  type Rule,
} from "@/entities/standard";
import { copy } from "@/shared/copy";
import { Button } from "@/shared/ui/button";
import { ConfirmDialog } from "@/shared/ui/confirm-dialog";

const rulesCopy = copy.rules;

type RuleCardActionsProps = {
  rule: Rule;
  canEdit: boolean;
  canCreate: boolean;
  onEdit: () => void;
  onCopied: (ruleId: string) => void;
  onDeleted: () => void;
};

export function RuleCardActions({
  rule,
  canEdit,
  canCreate,
  onEdit,
  onCopied,
  onDeleted,
}: RuleCardActionsProps) {
  const [error, setError] = useState<string | null>(null);
  const [isConfirmDeleteOpen, setIsConfirmDeleteOpen] = useState(false);
  const copyRule = useCopyRule();
  const deleteRule = useDeleteRule();
  // The shared required rule is unique, so there is nothing to copy.
  const isCopyAllowed = canCreate && rule.type !== "required";

  async function onCopy() {
    setError(null);
    try {
      const saved = await copyRule.mutateAsync(rule.id);
      onCopied(saved.id);
    } catch (err) {
      setError(rulesErrorMessage(err));
    }
  }

  async function onDelete() {
    setError(null);
    try {
      await deleteRule.mutateAsync({ ruleId: rule.id });
      setIsConfirmDeleteOpen(false);
      onDeleted();
    } catch (err) {
      setIsConfirmDeleteOpen(false);
      setError(rulesErrorMessage(err));
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-2">
        {canEdit ? (
          <Button onClick={onEdit} size="sm" type="button" variant="outline">
            {copy.common.edit}
          </Button>
        ) : null}
        {isCopyAllowed ? (
          <Button
            disabled={copyRule.isPending}
            onClick={() => void onCopy()}
            size="sm"
            type="button"
            variant="outline"
          >
            {copyRule.isPending ? rulesCopy.copyPending : rulesCopy.copyAsNew}
          </Button>
        ) : null}
        {canEdit ? (
          <Button
            onClick={() => setIsConfirmDeleteOpen(true)}
            size="sm"
            type="button"
            variant="destructive"
          >
            {rulesCopy.delete}
          </Button>
        ) : null}
      </div>
      {error ? (
        <p className="text-destructive text-sm" role="alert">
          {error}
        </p>
      ) : null}
      <ConfirmDialog
        confirmLabel={rulesCopy.delete}
        description={rulesCopy.deleteDescription}
        isPending={deleteRule.isPending}
        onConfirm={() => void onDelete()}
        onOpenChange={setIsConfirmDeleteOpen}
        open={isConfirmDeleteOpen}
        title={rulesCopy.deleteTitle}
      />
    </div>
  );
}
