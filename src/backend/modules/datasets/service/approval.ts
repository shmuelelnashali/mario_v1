import "server-only";

import {
  listSentWorkRows,
  reopenWorkRows,
  resolveStagingTable,
  returnWorkRows,
  rowStageOf,
  sendWorkRows,
  withdrawWorkRows,
  type WorkRow,
} from "@/core/physical";
import { ConflictError } from "@/core/errors";
import { getCatalogById } from "@/modules/catalog/public";
import {
  can,
  getAuthzSnapshot,
  listUserDisplayNames,
} from "@/modules/identity/public";
import {
  approveIntoCommit,
  findCommitReplay,
  relayCommitsNow,
} from "@/modules/publishing/public";
import {
  loadStandardSnapshot,
  type StandardSnapshot,
} from "@/modules/standards/public";

import * as repo from "../repository";
import {
  rowActionResultSchema,
  type PendingApprovalDataset,
  type PendingApprovalTable,
  type ReturnRowsBody,
  type RowActionResult,
  type RowSelectionBody,
  type SendSelectionBody,
} from "../schemas";
import { requireDatasetAccess } from "./access";
import { requireDataset } from "./dataset";
import { refreshEntityStatus } from "./entity-status";
import { gridColumnEdits } from "./grid-column-edits";
import {
  loadRowsById,
  loadRowsContext,
  type DatasetRowsContext,
} from "./rows-context";
import { getDatasetWorkTables, workFieldKeys } from "./work-tables";

/** Rows read and sent per round trip. */
const SEND_BATCH = 500;

/** Rows of one Dataset shown at a time; approving them brings the next. */
const PENDING_LIMIT = 200;

/**
 * The rows no check fails as an error, by the rules as they are now. The
 * stored results may be older than the rules, so the rows are checked again
 * first, and each gets the status (and results) it should have.
 */
async function readyRows(
  ctx: DatasetRowsContext,
  rows: readonly WorkRow[],
): Promise<WorkRow[]> {
  const checked = await refreshEntityStatus({
    ...ctx,
    rowIds: rows.map((row) => row.row_id),
  });
  return rows.filter((row) => checked.get(row.row_id)?.status === "ready");
}

/** Send the rows that are ready. Returns how many were sent. */
async function sendReadyRows(
  ctx: DatasetRowsContext,
  rows: readonly WorkRow[],
): Promise<number> {
  return sendWorkRows({
    workTable: ctx.workTable,
    rows: await readyRows(ctx, rows),
    sentBy: ctx.userId,
  });
}

/**
 * Send the selected rows that are ready to the team lead's approval. Other
 * selected rows (not ready, or sent already) are skipped and counted.
 */
export async function sendSelection(
  request: Request,
  datasetId: string,
  body: SendSelectionBody,
): Promise<RowActionResult> {
  const ctx = await loadRowsContext(request, { datasetId, access: "draft" });
  const [pair, { rounds }] = await Promise.all([
    getDatasetWorkTables(datasetId),
    repo.findSelection({ userId: ctx.userId, datasetId }),
  ]);
  const selected = await repo.countSelectedRows(pair, rounds);
  if (selected !== body.expected_selected) {
    throw new ConflictError(
      `The selection has ${selected} rows, not ${body.expected_selected}; recount and retry`,
    );
  }
  let sent = 0;
  let afterRowId: string | null = null;
  for (;;) {
    const rows = await repo.listSelectedReadyRows(pair, {
      rounds,
      fieldKeys: ctx.fieldKeys,
      afterRowId,
      limit: SEND_BATCH,
    });
    sent += await sendReadyRows(ctx, rows);
    const last = rows.at(-1);
    if (!last || rows.length < SEND_BATCH) break;
    afterRowId = last.row_id;
  }
  return { changed: sent, skipped: selected - sent };
}

type Scope = { request: Request; datasetId: string };

function rowResult(body: RowSelectionBody, changed: number): RowActionResult {
  return { changed, skipped: new Set(body.row_ids).size - changed };
}

/** Send these rows, as above. */
export async function sendRows(
  { request, datasetId }: Scope,
  body: RowSelectionBody,
): Promise<RowActionResult> {
  const ctx = await loadRowsContext(request, { datasetId, access: "draft" });
  const rows = await loadRowsById(ctx, body.row_ids);
  return rowResult(body, await sendReadyRows(ctx, [...rows.values()]));
}

/** Take sent rows back for editing, as long as they were not approved. */
export async function withdrawRows(
  { request, datasetId }: Scope,
  body: RowSelectionBody,
): Promise<RowActionResult> {
  const ctx = await loadRowsContext(request, { datasetId, access: "draft" });
  const rowIds = await withdrawWorkRows({
    workTable: ctx.workTable,
    rowIds: body.row_ids,
  });
  await refreshEntityStatus({ ...ctx, rowIds });
  return rowResult(body, rowIds.length);
}

/**
 * Approve sent rows into a Commit, which the publish worker writes to the
 * external target. Only a team lead: `publish` on the Dataset's catalog.
 * They may have edited it since, so a row a check now fails as an error is
 * skipped and counted as `incomplete`. The same key gets the same answer.
 */
export async function approveRows(
  { request, datasetId, idempotencyKey }: Scope & { idempotencyKey: string },
  body: RowSelectionBody,
): Promise<RowActionResult> {
  const ctx = await loadRowsContext(request, { datasetId, access: "approve" });
  const key = { approvedBy: ctx.userId, idempotencyKey, datasetId };
  const replay = await findCommitReplay(key);
  if (replay) return rowActionResultSchema.parse(replay);
  const rows = [...(await loadRowsById(ctx, body.row_ids)).values()].filter(
    (row) => rowStageOf(row) === "sent",
  );
  const full = await readyRows(ctx, rows);
  const result = await approveIntoCommit({
    ...key,
    catalogId: ctx.catalogId,
    workTable: ctx.workTable,
    rows: full,
    respond: (approved, commitId): RowActionResult => ({
      ...rowResult(body, approved),
      details: { incomplete: rows.length - full.length },
      ...(commitId ? { commit_id: commitId } : {}),
    }),
  });
  if (result.commit_id) await relayCommitsNow();
  return result;
}

/** Send rows back to the editor with a note. Only a team lead, as above. */
export async function returnRows(
  { request, datasetId }: Scope,
  body: ReturnRowsBody,
): Promise<RowActionResult> {
  await requireDatasetAccess(request, datasetId, "publish");
  const { enrichmentTable } = await getDatasetWorkTables(datasetId);
  const returned = await returnWorkRows({
    workTable: enrichmentTable,
    rowIds: body.row_ids,
    note: body.note,
  });
  return rowResult(body, returned);
}

/**
 * Undo an approval: the rows wait for the team lead again. Rows whose write to
 * the external target began are skipped.
 */
export async function reopenRows(
  { request, datasetId }: Scope,
  body: RowSelectionBody,
): Promise<RowActionResult> {
  await requireDatasetAccess(request, datasetId, "publish");
  const { enrichmentTable } = await getDatasetWorkTables(datasetId);
  const reopened = await reopenWorkRows({
    workTable: enrichmentTable,
    rowIds: body.row_ids,
  });
  return rowResult(body, reopened);
}

type SentRows = Awaited<ReturnType<typeof listSentWorkRows>>["rows"];

/** The sent rows by target table, each with that table's own columns. */
function groupPendingRows(input: {
  snapshot: StandardSnapshot;
  fieldKeys: readonly string[];
  rows: SentRows;
  userNames: ReadonlyMap<string, string>;
}): PendingApprovalTable[] {
  const { snapshot, fieldKeys, rows, userNames } = input;
  const edits = gridColumnEdits(snapshot);
  const tableIds = [...new Set(rows.map((row) => row.target_table_id ?? ""))];
  return tableIds.map((tableId) => {
    const table = snapshot.tables.find((t) => t.table_id === tableId);
    const columns = snapshot.fields
      .filter((field) => field.table_key === table?.table_key && !field.is_id)
      .map((field) => field.physical_name)
      .filter((name) => fieldKeys.includes(name));
    return {
      table_id: tableId,
      table_name: table?.name ?? tableId,
      columns,
      rows: rows
        .filter((row) => (row.target_table_id ?? "") === tableId)
        .map((row) => ({
          row_id: row.row_id,
          sent_by: userNames.get(row.sent_by ?? "") ?? "",
          sent_at: new Date(row.sent_at ?? 0).toISOString(),
          values: columns.map((name) => {
            const value = row.fields[name] ?? "";
            return edits.get(name)?.labels[value] ?? value;
          }),
        })),
    };
  });
}

async function loadPendingDataset(
  datasetId: string,
): Promise<PendingApprovalDataset | null> {
  const workTable = await resolveStagingTable(datasetId, "enrichment");
  if (!workTable) return null;
  const dataset = await requireDataset(datasetId);
  const [snapshot, catalog] = await Promise.all([
    loadStandardSnapshot(dataset.catalog_id),
    getCatalogById(dataset.catalog_id),
  ]);
  const fieldKeys = workFieldKeys(dataset, snapshot);
  const { total, rows } = await listSentWorkRows({
    workTable,
    fieldKeys,
    limit: PENDING_LIMIT,
  });
  if (total === 0) return null;
  const userNames = await listUserDisplayNames(
    rows.flatMap((row) => (row.sent_by ? [row.sent_by] : [])),
  );
  return {
    dataset_id: dataset.id,
    dataset_name: dataset.name,
    catalog_name: catalog?.display_name ?? "",
    total,
    tables: groupPendingRows({ snapshot, fieldKeys, rows, userNames }),
  };
}

/**
 * RSC: what waits for the signed-in user's approval, by Dataset. Null when
 * they are not a team lead (`publish`) of any team.
 */
export async function listPendingApprovals(): Promise<
  PendingApprovalDataset[] | null
> {
  const snap = await getAuthzSnapshot();
  const isTeamLead =
    snap.user.isSuperAdmin ||
    [...snap.membershipPermissions.values()].some((actions) =>
      actions.has("publish"),
    );
  if (!isTeamLead) return null;
  const pending: PendingApprovalDataset[] = [];
  for (const { id, catalogId } of await repo.listDatasetRows()) {
    if (!(await can({ type: "particular", action: "publish", catalogId }))) {
      continue;
    }
    const dataset = await loadPendingDataset(id);
    if (dataset) pending.push(dataset);
  }
  return pending;
}
