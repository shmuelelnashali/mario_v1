"use client";

import { ArrowDownIcon, ArrowUpIcon } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import {
  movableFields,
  planMove,
  type MoveDirection,
} from "../lib/reorder-fields";
import {
  invalidateStandardOnStale,
  standardErrorMessage,
  usePatchTableField,
  type TableField,
} from "@/entities/standard";
import { copy } from "@/shared/copy";
import { Button } from "@/shared/ui/button";

const cardCopy = copy.standard.editor.card;

type FieldOrderButtonsProps = {
  catalogId: string;
  field: TableField;
  /** Every field of the version; the table's order is derived from it. */
  fields: readonly TableField[];
};

/**
 * Up / down arrows for a field's place in its table. A move is one or two `PATCH`es (only the
 * fields whose `sort_order` changes); a failure in between is refreshed from the server.
 */
export function FieldOrderButtons({
  catalogId,
  field,
  fields,
}: FieldOrderButtonsProps) {
  const queryClient = useQueryClient();
  const patch = usePatchTableField({ catalogId });
  const [error, setError] = useState<string | null>(null);
  const ordered = movableFields(fields, field.catalog_table_id);
  const position = ordered.findIndex((item) => item.id === field.id);

  async function move(direction: MoveDirection) {
    setError(null);
    const plan = planMove({ ordered, fieldId: field.id, direction });
    try {
      for (const step of plan) {
        await patch.mutateAsync({
          fieldId: step.fieldId,
          rowVersion: step.rowVersion,
          body: { sort_order: step.sortOrder },
        });
      }
    } catch (failure) {
      setError(standardErrorMessage(failure));
      invalidateStandardOnStale(queryClient, failure, catalogId);
    }
  }

  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center gap-2">
        <span className="text-sm">{cardCopy.order}</span>
        <Button
          aria-label={cardCopy.moveUp}
          disabled={position <= 0 || patch.isPending}
          onClick={() => void move("up")}
          size="icon-sm"
          type="button"
          variant="outline"
        >
          <ArrowUpIcon aria-hidden />
        </Button>
        <Button
          aria-label={cardCopy.moveDown}
          disabled={
            position < 0 || position >= ordered.length - 1 || patch.isPending
          }
          onClick={() => void move("down")}
          size="icon-sm"
          type="button"
          variant="outline"
        >
          <ArrowDownIcon aria-hidden />
        </Button>
      </div>
      {error ? (
        <p className="text-destructive text-xs" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
