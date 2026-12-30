import { configureApiClient } from "@/shared/api/client";
import {
  catalogStandardFieldsCreate,
  catalogStandardFieldsDelete,
  catalogStandardFieldsList,
  catalogStandardFieldsPatch,
  type CreateTableFieldBody,
  type PatchTableFieldBody,
  type TableField,
  type TableFieldListResponse,
} from "@/shared/api/generated";
import {
  zTableField,
  zTableFieldListResponse,
} from "@/shared/api/generated/zod.gen";
import { ifMatchHeaders, unwrapResult } from "@/shared/api";

import { toStandardApiErrorFromResult } from "./standard-api-error";

export type { TableField };
export type TableFieldList = TableFieldListResponse;

type CatalogScope = { catalogId: string };

function confirmQuery(isConfirmed: boolean | undefined) {
  return isConfirmed ? { confirm_structure_change: true } : undefined;
}

export async function fetchTableFields(
  scope: CatalogScope,
): Promise<TableFieldList> {
  configureApiClient();
  const result = await catalogStandardFieldsList({ path: scope });
  return unwrapResult(
    result,
    (data) => zTableFieldListResponse.parse(data),
    toStandardApiErrorFromResult,
  );
}

export async function createTableField(
  scope: CatalogScope & {
    body: CreateTableFieldBody;
    confirmStructureChange?: boolean;
  },
): Promise<TableField> {
  configureApiClient();
  const result = await catalogStandardFieldsCreate({
    path: { catalogId: scope.catalogId },
    query: confirmQuery(scope.confirmStructureChange),
    body: scope.body,
  });
  return unwrapResult(
    result,
    (data) => zTableField.parse(data),
    toStandardApiErrorFromResult,
  );
}

export async function patchTableField(
  input: CatalogScope & {
    fieldId: string;
    body: PatchTableFieldBody;
    rowVersion: number;
    confirmStructureChange?: boolean;
  },
): Promise<TableField> {
  configureApiClient();
  const result = await catalogStandardFieldsPatch({
    path: {
      catalogId: input.catalogId,
      fieldId: input.fieldId,
    },
    query: confirmQuery(input.confirmStructureChange),
    body: input.body,
    headers: ifMatchHeaders(input.rowVersion),
  });
  return unwrapResult(
    result,
    (data) => zTableField.parse(data),
    toStandardApiErrorFromResult,
  );
}

export async function deleteTableField(
  input: CatalogScope & {
    fieldId: string;
    rowVersion: number;
    confirmStructureChange?: boolean;
  },
): Promise<void> {
  configureApiClient();
  const result = await catalogStandardFieldsDelete({
    path: {
      catalogId: input.catalogId,
      fieldId: input.fieldId,
    },
    query: confirmQuery(input.confirmStructureChange),
    headers: ifMatchHeaders(input.rowVersion),
  });
  if (result.error) {
    throw toStandardApiErrorFromResult(result);
  }
}
