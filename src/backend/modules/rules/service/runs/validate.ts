/**
 * The "validate" run: re-check every row of a Dataset against its catalog's
 * validation rules (after the rules change). Lives beside the other Dataset
 * runs; the checks themselves are the validation module's.
 * Docs (Hebrew): docs/validation.md
 */
import "server-only";

import { requireIdempotencyKey } from "@/core/http/idempotency";
import {
  getDatasetWorkTables,
  requireDatasetAccess,
  storeEntityStatuses,
  workFieldKeys,
} from "@/modules/datasets/public";
import {
  createOrReuseRun,
  datasetRunState,
  type RunDto,
} from "@/modules/runs/public";
import {
  loadStandardSnapshot,
  snapshotTrees,
} from "@/modules/standards/public";
import {
  checksFingerprint,
  hasChecks,
  validateWorkTable,
} from "../work-validation";

/** Start re-checking every row of the Dataset (a tracked run). */
export async function startValidationRun(
  request: Request,
  input: { datasetId: string },
): Promise<{ dto: RunDto; created: boolean }> {
  const { user, dataset } = await requireDatasetAccess(
    request,
    input.datasetId,
    "update_table",
  );
  return createOrReuseRun({
    userId: user.id,
    operationType: "validate",
    datasetId: input.datasetId,
    idempotencyKey: requireIdempotencyKey(request),
    requestBody: {},
    execute: async ({ checkpoint }) => {
      // Read when the run starts, so it checks against the rules as they are.
      const snapshot = await loadStandardSnapshot(dataset.catalog_id);
      const { rawTable, enrichmentTable } = await getDatasetWorkTables(
        dataset.id,
      );
      const { trees } = snapshotTrees(snapshot);
      return validateWorkTable({
        snapshot,
        workTable: enrichmentTable,
        fieldKeys: workFieldKeys(dataset, snapshot),
        raw: { rawTable, columns: dataset.raw_columns },
        checkpoint,
        // Ready or not follows the checks: each batch's status with them.
        onBatch: async (rows, results) => {
          await storeEntityStatuses(
            { workTable: enrichmentTable, trees },
            rows,
            results,
          );
        },
      });
    },
  });
}

function fingerprintOf(result: unknown): string | null {
  if (typeof result !== "object" || result === null) return null;
  const value = (result as { fingerprint?: unknown }).fingerprint;
  return typeof value === "string" ? value : null;
}

/**
 * Whether the Dataset's stored results still match its catalog's rules: stale
 * when the rules changed since the last validate run, or when it never had
 * one and there is something to check. The page starts a run when stale.
 */
export async function getValidationState(
  request: Request,
  input: { datasetId: string },
): Promise<{ is_stale: boolean; active_run_id: string | null }> {
  const { dataset } = await requireDatasetAccess(
    request,
    input.datasetId,
    "view_datasets",
  );
  const [snapshot, state] = await Promise.all([
    loadStandardSnapshot(dataset.catalog_id),
    datasetRunState(dataset.id, "validate"),
  ]);
  if (state.activeRunId) {
    return { is_stale: false, active_run_id: state.activeRunId };
  }
  const last = fingerprintOf(state.lastResult);
  const isStale =
    last === null ? hasChecks(snapshot) : last !== checksFingerprint(snapshot);
  return { is_stale: isStale, active_run_id: null };
}
