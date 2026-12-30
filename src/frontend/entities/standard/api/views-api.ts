import { configureApiClient } from "@/shared/api/client";
import {
  catalogViewsGenerateSql,
  catalogViewsList,
  catalogViewsSave,
  catalogViewVersionsDelete,
  catalogViewVersionsList,
  type CatalogView,
  type CatalogViewListResponse,
  type CatalogViewVersion,
  type CatalogViewVersionListResponse,
  type GenerateCatalogViewSqlBody,
  type GenerateCatalogViewSqlResponse,
  type SaveCatalogViewBody,
} from "@/shared/api/generated";
import {
  zCatalogView,
  zCatalogViewListResponse,
  zCatalogViewVersionListResponse,
  zGenerateCatalogViewSqlResponse,
} from "@/shared/api/generated/zod.gen";
import { unwrapResult } from "@/shared/api";

import { toStandardApiErrorFromResult } from "./standard-api-error";

export type {
  CatalogView,
  CatalogViewVersion,
  CatalogViewVersionListResponse,
  GenerateCatalogViewSqlBody,
  SaveCatalogViewBody,
};

type CatalogScope = { catalogId: string };

export async function fetchCatalogViews(
  scope: CatalogScope,
): Promise<CatalogViewListResponse> {
  configureApiClient();
  const result = await catalogViewsList({ path: scope });
  return unwrapResult(
    result,
    (data) => zCatalogViewListResponse.parse(data),
    toStandardApiErrorFromResult,
  );
}

export async function fetchCatalogViewVersions(
  scope: CatalogScope & { viewId: string },
): Promise<CatalogViewVersionListResponse> {
  configureApiClient();
  const result = await catalogViewVersionsList({ path: scope });
  return unwrapResult(
    result,
    (data) => zCatalogViewVersionListResponse.parse(data),
    toStandardApiErrorFromResult,
  );
}

export async function deleteCatalogViewVersion(
  scope: CatalogScope & { viewId: string; versionId: string },
): Promise<void> {
  configureApiClient();
  const result = await catalogViewVersionsDelete({ path: scope });
  if (result.error) {
    throw toStandardApiErrorFromResult(result);
  }
}

export async function generateCatalogViewSql(input: {
  catalogId: string;
  body: GenerateCatalogViewSqlBody;
}): Promise<GenerateCatalogViewSqlResponse> {
  configureApiClient();
  const result = await catalogViewsGenerateSql({
    path: { catalogId: input.catalogId },
    body: input.body,
  });
  return unwrapResult(
    result,
    (data) => zGenerateCatalogViewSqlResponse.parse(data),
    toStandardApiErrorFromResult,
  );
}

export async function saveCatalogView(input: {
  catalogId: string;
  body: SaveCatalogViewBody;
}): Promise<CatalogView> {
  configureApiClient();
  const result = await catalogViewsSave({
    path: { catalogId: input.catalogId },
    body: input.body,
  });
  return unwrapResult(
    result,
    (data) => zCatalogView.parse(data),
    toStandardApiErrorFromResult,
  );
}
