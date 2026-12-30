import "server-only";

import { withManageUow } from "@/core/db/uow";
import { NotFoundError } from "@/core/errors";

import * as repository from "../repository";
import { requireCatalogViewWriter } from "./shared";

/**
 * Deletes only the given version of a VIEW query.
 * Removing the VIEW object from SDE waits for the SDE connection. Audit
 * logging of deletes is not opened.
 */
export async function deleteCatalogViewVersion(
  request: Request,
  input: { catalogId: string; viewId: string; versionId: string },
): Promise<void> {
  await requireCatalogViewWriter(request, input.catalogId);
  const isDeleted = await withManageUow((tx) =>
    repository.deleteViewVersion(input, tx),
  );
  if (!isDeleted) {
    throw new NotFoundError("View version not found");
  }
}
