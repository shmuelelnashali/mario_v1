import "server-only";

import { NotFoundError } from "@/core/errors";
import { hasStagingGeometry, resolveStagingTable } from "@/core/physical";

import * as repo from "../repository";
import type {
  DatasetFeature,
  IdentifiedFeature,
  IdentifyFeatureBody,
} from "../schemas";
import { requireDatasetAccess } from "./access";

type RawTable = { name: string; hasGeometry: boolean };

/** The Dataset's raw table, after view_datasets on its catalog. */
async function resolveRawTable(
  request: Request,
  datasetId: string,
): Promise<RawTable> {
  await requireDatasetAccess(request, datasetId, "view_datasets");
  const name = await resolveStagingTable(datasetId, "raw");
  if (!name) {
    throw new NotFoundError("Dataset has no imported tables");
  }
  const hasGeometry = await hasStagingGeometry(name);
  return { name, hasGeometry };
}

/** Map click → the feature under it. Empty ground (or no geometry) is null. */
export async function identifyDatasetFeature(
  request: Request,
  datasetId: string,
  click: IdentifyFeatureBody,
): Promise<IdentifiedFeature> {
  const table = await resolveRawTable(request, datasetId);
  if (!table.hasGeometry) {
    return { mario_id: null };
  }
  return { mario_id: await repo.identifyFeature(table.name, click) };
}

/** One feature's geometry and raw columns, for the map highlight and card. */
export async function getDatasetFeature(
  request: Request,
  datasetId: string,
  marioId: string,
): Promise<DatasetFeature> {
  const table = await resolveRawTable(request, datasetId);
  const feature = await repo.findFeature(table.name, marioId, {
    hasGeometry: table.hasGeometry,
  });
  if (!feature) {
    throw new NotFoundError("Feature not found");
  }
  return feature;
}
