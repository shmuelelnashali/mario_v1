import "server-only";

import { requireIdempotencyKey } from "@/core/http/idempotency";
import { requireDatasetAccess } from "@/modules/datasets/public";
import {
  createOrReuseRun,
  type RunDto,
  type RunHooks,
  type SuggestionOperation,
  type SuggestionRunBody,
} from "@/modules/runs/public";

import type { RunRowsInput } from "./context";
import { runFill } from "./fill-run";
import { runTableRouting } from "./table-routes-run";

/**
 * Rule-driven runs. A column fill, a selection edit and the validation have
 * their own entries (`column-fill.ts`, `selection-edit.ts`, `validate.ts`).
 */
export type FillOperation = Exclude<
  SuggestionOperation,
  "column_fill" | "selection_edit" | "validate"
>;

/**
 * The three Dataset operations the API exposes. Column and value suggestions
 * are one fill now; both names stay so existing callers keep working.
 */
const EXECUTORS: Record<
  FillOperation,
  (input: RunRowsInput) => Promise<Record<string, unknown>>
> = {
  table_assignment: runTableRouting,
  column_suggestion: (input) => runFill(input, "column_suggestion"),
  value_suggestion: (input) => runFill(input, "value_suggestion"),
};

export async function startRulesRun(
  request: Request,
  input: {
    datasetId: string;
    operation: FillOperation;
    body: SuggestionRunBody;
  },
): Promise<{ dto: RunDto; created: boolean }> {
  const { user } = await requireDatasetAccess(
    request,
    input.datasetId,
    "update_table",
  );
  return createOrReuseRun({
    userId: user.id,
    operationType: input.operation,
    datasetId: input.datasetId,
    idempotencyKey: requireIdempotencyKey(request),
    requestBody: input.body,
    execute: (hooks: RunHooks) =>
      EXECUTORS[input.operation]({
        datasetId: input.datasetId,
        ruleIds: input.body.rule_ids,
        checkpoint: hooks.checkpoint,
      }),
  });
}
