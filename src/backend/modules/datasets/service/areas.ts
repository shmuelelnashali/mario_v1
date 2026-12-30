import "server-only";

import { NotFoundError, ValidationError } from "@/core/errors";
import { createSystemId } from "@/core/ids";

import * as repo from "../repository";
import type { CreateAreaBody, CreatedArea, DrawnArea } from "../schemas";
import { requireDatasetAccess } from "./access";

/** Stable `detail` the map maps to Hebrew. */
const EMPTY_AREA_DETAIL = "The drawn area has no area";

/**
 * Store an area drawn on the Dataset's map and return its id, which the
 * filter requests and the map's tiles carry from then on. Seeing the rows is
 * what it takes to filter them, so view_datasets is the bar.
 */
export async function createDatasetArea(
  request: Request,
  datasetId: string,
  body: CreateAreaBody,
): Promise<CreatedArea> {
  const { user } = await requireDatasetAccess(
    request,
    datasetId,
    "view_datasets",
  );
  if (!(await repo.hasArea(body.geometry))) {
    throw new ValidationError(EMPTY_AREA_DETAIL);
  }
  const id = createSystemId("ARA");
  await repo.insertArea({
    id,
    datasetId,
    geometry: body.geometry,
    createdBy: user.id,
  });
  return { id };
}

/**
 * Drop the Dataset's drawn areas with the rest of its work-DB state. No check
 * here: the deletion that calls it has already authorized the caller.
 */
export async function deleteDatasetAreas(datasetId: string): Promise<void> {
  await repo.deleteDatasetAreas(datasetId);
}

/** An area to draw again — a filter restored by id has no shape on the map. */
export async function getDatasetArea(
  request: Request,
  datasetId: string,
  areaId: string,
): Promise<DrawnArea> {
  await requireDatasetAccess(request, datasetId, "view_datasets");
  const geometry = await repo.findAreaGeometry(datasetId, areaId);
  if (!geometry) {
    throw new NotFoundError("Area not found");
  }
  return { id: areaId, geometry };
}
