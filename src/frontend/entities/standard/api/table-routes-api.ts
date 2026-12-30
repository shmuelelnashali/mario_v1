import { configureApiClient } from "@/shared/api/client";
import {
  tableRoutesCreate,
  tableRoutesDelete,
  tableRoutesList,
  tableRoutesPatch,
  type CreateTableRouteBody,
  type PatchTableRouteBody,
  type TableRoute,
  type TableRouteListResponse,
} from "@/shared/api/generated";
import {
  zTableRoute,
  zTableRouteListResponse,
} from "@/shared/api/generated/zod.gen";
import { ifMatchHeaders, unwrapResult } from "@/shared/api";

import { toStandardApiErrorFromResult } from "./standard-api-error";

export type { CreateTableRouteBody, PatchTableRouteBody, TableRoute };

type CatalogScope = { catalogId: string };

export async function fetchTableRoutes(
  scope: CatalogScope,
): Promise<TableRouteListResponse> {
  configureApiClient();
  const result = await tableRoutesList({ path: scope });
  return unwrapResult(
    result,
    (data) => zTableRouteListResponse.parse(data),
    toStandardApiErrorFromResult,
  );
}

export async function createTableRoute(
  scope: CatalogScope & { body: CreateTableRouteBody },
): Promise<TableRoute> {
  configureApiClient();
  const result = await tableRoutesCreate({
    path: { catalogId: scope.catalogId },
    body: scope.body,
  });
  return unwrapResult(
    result,
    (data) => zTableRoute.parse(data),
    toStandardApiErrorFromResult,
  );
}

export async function patchTableRoute(
  scope: CatalogScope & {
    id: string;
    body: PatchTableRouteBody;
    rowVersion: number;
  },
): Promise<TableRoute> {
  configureApiClient();
  const result = await tableRoutesPatch({
    path: { catalogId: scope.catalogId, id: scope.id },
    body: scope.body,
    headers: ifMatchHeaders(scope.rowVersion),
  });
  return unwrapResult(
    result,
    (data) => zTableRoute.parse(data),
    toStandardApiErrorFromResult,
  );
}

export async function deleteTableRoute(
  scope: CatalogScope & { id: string },
): Promise<void> {
  configureApiClient();
  const result = await tableRoutesDelete({
    path: { catalogId: scope.catalogId, id: scope.id },
  });
  if (result.error) {
    throw toStandardApiErrorFromResult(result);
  }
}
