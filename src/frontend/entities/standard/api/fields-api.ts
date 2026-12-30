import { configureApiClient } from "@/shared/api/client";
import {
  fieldDefinitionsApprove,
  fieldDefinitionsCreate,
  fieldDefinitionsGet,
  fieldDefinitionsList,
  fieldDefinitionsPatch,
  fieldDefinitionsReject,
  fieldDefinitionsResubmit,
  fieldDefinitionsRetire,
  type CreateFieldDefinitionBody,
  type FieldDefinition,
  type FieldDefinitionListResponse,
  type PatchFieldDefinitionBody,
  type RejectFieldDefinitionBody,
} from "@/shared/api/generated";
import {
  zFieldDefinition,
  zFieldDefinitionListResponse,
} from "@/shared/api/generated/zod.gen";

import { toFieldsApiErrorFromResult } from "./fields-api-error";

export type { FieldDefinition };
export type FieldDefinitionList = FieldDefinitionListResponse;

type SdkResult<T> = {
  data?: T;
  error?: unknown;
  response: Response;
};

function unwrap<T>(result: SdkResult<T>, parse: (data: unknown) => T): T {
  if (result.error || result.data === undefined) {
    throw toFieldsApiErrorFromResult({
      error: result.error,
      response: result.response,
    });
  }
  return parse(result.data);
}

function ifMatchHeaders(rowVersion: number): { "If-Match": string } {
  return { "If-Match": String(rowVersion) };
}

export async function fetchFieldDefinitions(): Promise<FieldDefinitionList> {
  configureApiClient();
  const result = await fieldDefinitionsList();
  return unwrap(result, (data) => zFieldDefinitionListResponse.parse(data));
}

export async function fetchFieldDefinition(
  fieldId: string,
): Promise<FieldDefinition> {
  configureApiClient();
  const result = await fieldDefinitionsGet({ path: { fieldId } });
  return unwrap(result, (data) => zFieldDefinition.parse(data));
}

export async function createFieldDefinition(
  body: CreateFieldDefinitionBody,
): Promise<FieldDefinition> {
  configureApiClient();
  const result = await fieldDefinitionsCreate({ body });
  return unwrap(result, (data) => zFieldDefinition.parse(data));
}

export async function updateFieldDefinition(input: {
  fieldId: string;
  body: PatchFieldDefinitionBody;
  rowVersion: number;
}): Promise<FieldDefinition> {
  configureApiClient();
  const result = await fieldDefinitionsPatch({
    path: { fieldId: input.fieldId },
    body: input.body,
    headers: ifMatchHeaders(input.rowVersion),
  });
  return unwrap(result, (data) => zFieldDefinition.parse(data));
}

export async function resubmitFieldDefinition(input: {
  fieldId: string;
  rowVersion: number;
}): Promise<FieldDefinition> {
  configureApiClient();
  const result = await fieldDefinitionsResubmit({
    path: { fieldId: input.fieldId },
    headers: ifMatchHeaders(input.rowVersion),
  });
  return unwrap(result, (data) => zFieldDefinition.parse(data));
}

export async function approveFieldDefinition(input: {
  fieldId: string;
  rowVersion: number;
}): Promise<FieldDefinition> {
  configureApiClient();
  const result = await fieldDefinitionsApprove({
    path: { fieldId: input.fieldId },
    headers: ifMatchHeaders(input.rowVersion),
  });
  return unwrap(result, (data) => zFieldDefinition.parse(data));
}

export async function rejectFieldDefinition(input: {
  fieldId: string;
  body: RejectFieldDefinitionBody;
  rowVersion: number;
}): Promise<FieldDefinition> {
  configureApiClient();
  const result = await fieldDefinitionsReject({
    path: { fieldId: input.fieldId },
    body: input.body,
    headers: ifMatchHeaders(input.rowVersion),
  });
  return unwrap(result, (data) => zFieldDefinition.parse(data));
}

export async function retireFieldDefinition(input: {
  fieldId: string;
  rowVersion: number;
}): Promise<FieldDefinition> {
  configureApiClient();
  const result = await fieldDefinitionsRetire({
    path: { fieldId: input.fieldId },
    headers: ifMatchHeaders(input.rowVersion),
  });
  return unwrap(result, (data) => zFieldDefinition.parse(data));
}
