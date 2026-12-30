import "server-only";

import { ForbiddenError, NotFoundError } from "@/core/errors";
import {
  assertCanForRequest,
  requireActor,
  type AuthenticatedUser,
  type AuthzSnapshot,
} from "@/modules/identity/public";

import * as repo from "../repository";

function canViewCatalog(
  user: AuthenticatedUser,
  snap: AuthzSnapshot,
  catalogId: string | null,
): boolean {
  if (user.isSuperAdmin) {
    return true;
  }
  return catalogId !== null && snap.catalogIds.has(catalogId);
}

export async function requireVisibleUploadBatch(
  request: Request,
  batchId: string,
) {
  const { user, snap } = await requireActor(request);
  const batch = await repo.findUploadBatchById(batchId);
  if (!batch) {
    throw new NotFoundError("Upload batch not found");
  }
  if (batch.uploadedBy === user.id || user.isSuperAdmin) {
    return { user, snap, batch };
  }
  if (!canViewCatalog(user, snap, batch.catalogId)) {
    throw new NotFoundError("Upload batch not found");
  }
  return { user, snap, batch };
}

export async function requireDeletableUploadBatch(
  request: Request,
  batchId: string,
) {
  const visible = await requireVisibleUploadBatch(request, batchId);
  if (
    visible.batch.uploadedBy === visible.user.id ||
    visible.user.isSuperAdmin
  ) {
    return visible;
  }
  if (!visible.batch.catalogId) {
    throw new ForbiddenError("Missing required permission");
  }
  await assertCanForRequest(request, {
    type: "particular",
    action: "upload",
    catalogId: visible.batch.catalogId,
  });
  return visible;
}

export function assertCatalogFilterAllowed(
  user: AuthenticatedUser,
  snap: AuthzSnapshot,
  catalogId: string | undefined,
): void {
  if (!catalogId) {
    return;
  }
  if (!canViewCatalog(user, snap, catalogId)) {
    throw new ForbiddenError("Catalog is not accessible");
  }
}
