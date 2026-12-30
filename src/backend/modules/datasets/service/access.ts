import "server-only";

import type { WritableStage } from "@/core/physical";
import {
  assertCanForRequest,
  assertCanWithSnapshot,
  can,
  canWithSnapshot,
  getAuthzSnapshot,
  requireActor,
  type ParticularAction,
} from "@/modules/identity/public";

import type { RowPermissions } from "../schemas";
import { requireDataset } from "./dataset";

/** The Dataset, for a caller holding `action` on its catalog. */
export async function requireDatasetAccess(
  request: Request,
  datasetId: string,
  action: ParticularAction,
) {
  const dataset = await requireDataset(datasetId);
  const user = await assertCanForRequest(request, {
    type: "particular",
    action,
    catalogId: dataset.catalog_id,
  });
  return { user, dataset };
}

/**
 * The Dataset, for a caller who may write some of its cells: drafts with
 * `update_table`, rows sent to approval with `publish` (the team lead).
 */
export async function requireCellAccess(request: Request, datasetId: string) {
  const dataset = await requireDataset(datasetId);
  const { user, snap } = await requireActor(request);
  const holds = (action: ParticularAction) => ({
    type: "particular" as const,
    action,
    catalogId: dataset.catalog_id,
  });
  const stages: WritableStage[] = [];
  if (canWithSnapshot(snap, holds("update_table"))) stages.push("draft");
  if (canWithSnapshot(snap, holds("publish"))) stages.push("sent");
  // Neither: refuse the way any other write does.
  if (stages.length === 0) assertCanWithSnapshot(snap, holds("update_table"));
  return { user, dataset, stages };
}

/**
 * RSC: what the signed-in user may do with the Dataset's rows. A super admin
 * may approve anywhere, but is a team lead only where a team gave them
 * `publish`.
 */
export async function getDatasetRowPermissions(
  datasetId: string,
): Promise<RowPermissions & { isTeamLead: boolean }> {
  const { catalog_id: catalogId } = await requireDataset(datasetId);
  const [canEdit, canApprove, snap] = await Promise.all([
    can({ type: "particular", action: "update_table", catalogId }),
    can({ type: "particular", action: "publish", catalogId }),
    getAuthzSnapshot(),
  ]);
  const teamIds = snap.teamsForCatalog.get(catalogId) ?? [];
  const isTeamLead = teamIds.some((teamId) =>
    snap.membershipPermissions.get(teamId)?.has("publish"),
  );
  return { canEdit, canApprove, isTeamLead };
}
