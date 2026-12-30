import "server-only";

import { NotFoundError, ValidationError } from "@/core/errors";
import { getCatalogById } from "@/modules/catalog/public";
import { createDataset, snapshotColumnNames } from "@/modules/datasets/public";
import { loadStandardSnapshot } from "@/modules/standards/public";
import { requireUploadCapability } from "@/modules/runs/public";

import * as repo from "../repository";
import type { AssociationBody } from "../schemas";
import { suggestColumns } from "./inspect";
import { syncBatchCatalog } from "./batches";
import { requireOwnedUpload, toUploadResponse } from "./shared";

/** Stable `detail` the upload UI maps to Hebrew. */
const CATALOG_NOT_READY_DETAIL =
  "The catalog needs an active table with at least one field before uploads";

/**
 * The work columns of a new Dataset, from the catalog's live standard. A
 * catalog with no field beyond the identity ones has nothing to work on.
 */
async function loadWorkColumns(catalogId: string) {
  const catalog = await getCatalogById(catalogId);
  if (!catalog?.is_active) {
    throw new NotFoundError("Catalog not found");
  }
  const snapshot = await loadStandardSnapshot(catalogId);
  if (!snapshot.fields.some((field) => !field.is_id)) {
    throw new ValidationError(CATALOG_NOT_READY_DETAIL);
  }
  return snapshotColumnNames(snapshot).map((name) => ({ name }));
}

function datasetNameFor(fileName: string): string {
  const stem = fileName.replace(/(\.gdb)?\.[^.]+$/i, "").trim();
  return stem.length > 0 ? stem : fileName;
}

export async function associateUpload(
  request: Request,
  uploadId: string,
  body: AssociationBody,
) {
  const { user, upload } = await requireOwnedUpload(request, uploadId);
  await requireUploadCapability(request, body.catalog_id);
  const workColumns = await loadWorkColumns(body.catalog_id);

  const layers = await repo.listLayers(uploadId);
  if (layers.length === 0) {
    throw new ValidationError("Inspect the upload before association");
  }
  await repo.updateLayerSelection(
    uploadId,
    layers.map((layer) => layer.sourceLayerKey),
  );

  for (const layer of layers) {
    if (!layer.columnConfig || layer.columnConfig.length === 0) {
      const suggested = await suggestColumns(
        request,
        uploadId,
        layer.sourceLayerKey,
      );
      await repo.updateLayerColumns({
        uploadId,
        layerKey: layer.sourceLayerKey,
        columnConfig: suggested.columns,
      });
    }
  }

  const dataset = await createDataset({
    catalogId: body.catalog_id,
    name: datasetNameFor(upload.originalFileName),
    workColumns,
    createdBy: user.id,
  });

  const updated = await repo.updateUpload(uploadId, {
    catalogId: body.catalog_id,
    datasetId: dataset.id,
    status: "configured",
  });
  await syncBatchCatalog(upload.batchId, body.catalog_id);

  return {
    ...toUploadResponse(updated ?? upload),
    dataset_id: dataset.id,
    catalog_id: body.catalog_id,
  };
}
