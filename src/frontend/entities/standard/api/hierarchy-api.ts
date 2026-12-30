import { configureApiClient } from "@/shared/api/client";
import {
  catalogStandardNodesCreate,
  catalogStandardNodesDelete,
  catalogStandardNodesList,
  catalogStandardValuesCreate,
  catalogStandardValuesDelete,
  catalogStandardValuesList,
  catalogStandardValuesPatch,
  type CreateTableFieldNodeBody,
  type CreateTableFieldValueBody,
  type PatchTableFieldValueBody,
  type TableFieldNode,
  type TableFieldValue,
} from "@/shared/api/generated";
import {
  zTableFieldNode,
  zTableFieldNodeListResponse,
  zTableFieldValue,
  zTableFieldValueListResponse,
} from "@/shared/api/generated/zod.gen";
import { ifMatchHeaders, unwrapResult } from "@/shared/api";

import { toStandardApiErrorFromResult } from "./standard-api-error";

export type { TableFieldNode, TableFieldValue };

type FieldScope = { catalogId: string; fieldId: string };

export async function fetchFieldValues(
  scope: FieldScope,
): Promise<TableFieldValue[]> {
  configureApiClient();
  const result = await catalogStandardValuesList({ path: scope });
  return unwrapResult(
    result,
    (data) => zTableFieldValueListResponse.parse(data),
    toStandardApiErrorFromResult,
  ).items;
}

export async function createFieldValue(
  input: FieldScope & { body: CreateTableFieldValueBody },
): Promise<TableFieldValue> {
  configureApiClient();
  const { body, ...path } = input;
  const result = await catalogStandardValuesCreate({ path, body });
  return unwrapResult(
    result,
    (data) => zTableFieldValue.parse(data),
    toStandardApiErrorFromResult,
  );
}

export async function patchFieldValue(
  input: FieldScope & {
    valueId: string;
    body: PatchTableFieldValueBody;
    rowVersion: number;
  },
): Promise<TableFieldValue> {
  configureApiClient();
  const { body, rowVersion, ...path } = input;
  const result = await catalogStandardValuesPatch({
    path,
    body,
    headers: ifMatchHeaders(rowVersion),
  });
  return unwrapResult(
    result,
    (data) => zTableFieldValue.parse(data),
    toStandardApiErrorFromResult,
  );
}

export async function deleteFieldValue(
  input: FieldScope & { valueId: string; rowVersion: number },
): Promise<void> {
  configureApiClient();
  const { rowVersion, ...path } = input;
  const result = await catalogStandardValuesDelete({
    path,
    headers: ifMatchHeaders(rowVersion),
  });
  if (result.error) {
    throw toStandardApiErrorFromResult(result);
  }
}

export async function fetchFieldNodes(
  scope: FieldScope,
): Promise<TableFieldNode[]> {
  configureApiClient();
  const result = await catalogStandardNodesList({ path: scope });
  return unwrapResult(
    result,
    (data) => zTableFieldNodeListResponse.parse(data),
    toStandardApiErrorFromResult,
  ).items;
}

export async function createFieldNode(
  input: FieldScope & { body: CreateTableFieldNodeBody },
): Promise<TableFieldNode> {
  configureApiClient();
  const { body, ...path } = input;
  const result = await catalogStandardNodesCreate({ path, body });
  return unwrapResult(
    result,
    (data) => zTableFieldNode.parse(data),
    toStandardApiErrorFromResult,
  );
}

export async function deleteFieldNode(
  input: FieldScope & { nodeId: string; rowVersion: number },
): Promise<void> {
  configureApiClient();
  const { rowVersion, ...path } = input;
  const result = await catalogStandardNodesDelete({
    path,
    headers: ifMatchHeaders(rowVersion),
  });
  if (result.error) {
    throw toStandardApiErrorFromResult(result);
  }
}
