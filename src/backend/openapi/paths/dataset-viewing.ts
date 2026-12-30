import type { OpenAPIRegistry } from "@asteasolutions/zod-to-openapi";
import { z, type ZodType } from "zod";

import { jsonBody, jsonContent, problems } from "../helpers";
import type { RegisteredSchemas } from "../register-components";

type ViewingPath = {
  method: "get" | "post" | "delete";
  path: string;
  operationId: string;
  tag: "processing" | "map" | "ingestion";
  summary: string;
  body?: ZodType;
  response: ZodType;
};

/** Reading a Dataset: grid pages, row selection, map features and areas, deletion. */
export function registerDatasetViewingPaths(
  registry: OpenAPIRegistry,
  schemas: RegisteredSchemas,
): void {
  const datasetParams = z.object({ datasetId: z.string() });
  const base = "/api/datasets/{datasetId}";

  const add = (input: ViewingPath) => {
    const params = input.path.includes("{marioId}")
      ? datasetParams.extend({ marioId: z.string() })
      : input.path.includes("{areaId}")
        ? datasetParams.extend({ areaId: z.string() })
        : datasetParams;
    registry.registerPath({
      method: input.method,
      path: input.path,
      operationId: input.operationId,
      tags: [input.tag],
      summary: input.summary,
      description: input.summary,
      request: {
        params,
        ...(input.body ? { body: jsonBody(input.body) } : {}),
      },
      responses: {
        "200": jsonContent(input.response, input.summary),
        ...problems(schemas.ProblemDetails, {
          "401": "Not authenticated",
          "403": "Forbidden",
          "404": "Not found",
          "422": "Validation failed",
        }),
      },
    });
  };

  add({
    method: "delete",
    path: base,
    operationId: "deleteDataset",
    tag: "ingestion",
    summary: "Delete a Dataset with its tables, uploads and runs",
    response: schemas.OkResponse,
  });
  add({
    method: "post",
    path: `${base}/raw-rows/query`,
    operationId: "datasetsQueryRawRows",
    tag: "processing",
    summary: "Read a page of source rows",
    body: schemas.RowsQueryBody,
    response: schemas.DatasetRowsPage,
  });
  add({
    method: "post",
    path: `${base}/enrichment-rows/query`,
    operationId: "datasetsQueryEnrichmentRows",
    tag: "processing",
    summary: "Read a page of work rows",
    body: schemas.RowsQueryBody,
    response: schemas.DatasetRowsPage,
  });
  add({
    method: "delete",
    path: `${base}/selection`,
    operationId: "datasetsClearSelection",
    tag: "processing",
    summary: "Clear the caller's row selection",
    response: schemas.SelectionState,
  });
  add({
    method: "get",
    path: `${base}/selection`,
    operationId: "datasetsGetSelection",
    tag: "processing",
    summary: "Read the caller's selection state for the map",
    response: schemas.SelectionState,
  });
  add({
    method: "post",
    path: `${base}/selection/rounds`,
    operationId: "datasetsAddSelectionRound",
    tag: "processing",
    summary: "Select or unselect every row a filter matches",
    body: schemas.SelectionRoundBody,
    response: schemas.SelectionState,
  });
  add({
    method: "post",
    path: `${base}/selection/rows`,
    operationId: "datasetsToggleSelectionRow",
    tag: "processing",
    summary: "Select or unselect one work row",
    body: schemas.SelectionRowBody,
    response: schemas.SelectionState,
  });
  add({
    method: "post",
    path: `${base}/selection/summary`,
    operationId: "datasetsSummarizeSelection",
    tag: "processing",
    summary: "Count the selection under a filter",
    body: schemas.SelectionSummaryBody,
    response: schemas.SelectionSummary,
  });
  add({
    method: "post",
    path: `${base}/rows/locate`,
    operationId: "datasetsLocateRow",
    tag: "processing",
    summary: "Find where a record sits under a filter",
    body: schemas.LocateRowBody,
    response: schemas.RowLocation,
  });
  add({
    method: "post",
    path: `${base}/features/identify`,
    operationId: "datasetsIdentifyFeature",
    tag: "map",
    summary: "Identify the feature under a map click",
    body: schemas.IdentifyFeatureBody,
    response: schemas.IdentifiedFeature,
  });
  add({
    method: "get",
    path: `${base}/features/{marioId}`,
    operationId: "datasetsGetFeature",
    tag: "map",
    summary: "Read one feature with its source columns",
    response: schemas.DatasetFeature,
  });
  add({
    method: "post",
    path: `${base}/areas`,
    operationId: "datasetsCreateArea",
    tag: "map",
    summary: "Store an area drawn on the map, to filter by",
    body: schemas.CreateAreaBody,
    response: schemas.CreatedArea,
  });
  add({
    method: "get",
    path: `${base}/areas/{areaId}`,
    operationId: "datasetsGetArea",
    tag: "map",
    summary: "Read a drawn area's shape, to draw it again",
    response: schemas.DrawnArea,
  });
  add({
    method: "post",
    path: `${base}/map-views`,
    operationId: "datasetsCreateMapView",
    tag: "map",
    summary: "Compile the filter on screen for the map's tiles",
    body: schemas.CreateMapViewBody,
    response: schemas.CreatedMapView,
  });
}
