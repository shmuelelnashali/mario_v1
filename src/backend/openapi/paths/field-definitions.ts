import type { OpenAPIRegistry } from "@asteasolutions/zod-to-openapi";
import { z } from "zod";

import {
  ifMatchHeaderSchema,
  jsonBody,
  jsonContent,
  problems,
} from "../helpers";
import type { RegisteredSchemas } from "../register-components";

export function registerFieldDefinitionPaths(
  registry: OpenAPIRegistry,
  schemas: RegisteredSchemas,
): void {
  const fieldIdParams = z.object({ fieldId: z.string() });

  registry.registerPath({
    method: "get",
    path: "/api/field-definitions",
    operationId: "fieldDefinitionsList",
    tags: ["standards"],
    summary: "List field definitions",
    description:
      "Approved and retired are visible to all authenticated users. Proposed/rejected are visible to the proposer, approvers, and Super Admin.",
    responses: {
      "200": jsonContent(
        schemas.FieldDefinitionListResponse,
        "Field definition list",
      ),
      ...problems(schemas.ProblemDetails, { "401": "Not authenticated" }),
    },
  });

  registry.registerPath({
    method: "post",
    path: "/api/field-definitions",
    operationId: "fieldDefinitionsCreate",
    tags: ["standards"],
    summary: "Submit field definition",
    description:
      "Creates a proposed field. Requires edit_catalog_schema on proposed_for_catalog_id.",
    request: { body: jsonBody(schemas.CreateFieldDefinitionBody) },
    responses: {
      "201": jsonContent(schemas.FieldDefinition, "Created"),
      ...problems(schemas.ProblemDetails, {
        "401": "Not authenticated",
        "403": "Forbidden",
        "404": "Catalog not found",
        "409": "Key conflict",
        "422": "Validation failed",
      }),
    },
  });

  registry.registerPath({
    method: "get",
    path: "/api/field-definitions/{fieldId}",
    operationId: "fieldDefinitionsGet",
    tags: ["standards"],
    summary: "Get field definition",
    description:
      "Returns one field definition if the caller may view it (approved/retired for all; proposed/rejected for proposer, approvers, or Super Admin).",
    request: { params: fieldIdParams },
    responses: {
      "200": jsonContent(schemas.FieldDefinition, "Field definition"),
      ...problems(schemas.ProblemDetails, {
        "401": "Not authenticated",
        "403": "Forbidden",
        "404": "Not found",
      }),
    },
  });

  registry.registerPath({
    method: "patch",
    path: "/api/field-definitions/{fieldId}",
    operationId: "fieldDefinitionsPatch",
    tags: ["standards"],
    summary: "Patch field definition meta",
    description:
      "Requires If-Match. Key cannot change after approved. Proposed/rejected: edit_catalog_schema on proposed catalog; approved/retired meta: approve_field_standards.",
    request: {
      params: fieldIdParams,
      headers: ifMatchHeaderSchema,
      body: jsonBody(schemas.PatchFieldDefinitionBody),
    },
    responses: {
      "200": jsonContent(schemas.FieldDefinition, "Updated"),
      ...problems(schemas.ProblemDetails, {
        "401": "Not authenticated",
        "403": "Forbidden",
        "404": "Not found",
        "409": "Conflict",
        "412": "Stale row_version",
        "422": "Validation failed",
      }),
    },
  });

  registry.registerPath({
    method: "post",
    path: "/api/field-definitions/{fieldId}/resubmit",
    operationId: "fieldDefinitionsResubmit",
    tags: ["standards"],
    summary: "Resubmit rejected field",
    description:
      "rejected → proposed. Requires If-Match and edit_catalog_schema.",
    request: { params: fieldIdParams, headers: ifMatchHeaderSchema },
    responses: {
      "200": jsonContent(schemas.FieldDefinition, "Resubmitted"),
      ...problems(schemas.ProblemDetails, {
        "401": "Not authenticated",
        "403": "Forbidden",
        "404": "Not found",
        "409": "Invalid transition",
        "412": "Stale row_version",
        "422": "Validation failed",
      }),
    },
  });

  registry.registerPath({
    method: "post",
    path: "/api/field-definitions/{fieldId}/approve",
    operationId: "fieldDefinitionsApprove",
    tags: ["standards"],
    summary: "Approve field definition",
    description:
      "proposed → approved. Requires If-Match and approve_field_standards.",
    request: { params: fieldIdParams, headers: ifMatchHeaderSchema },
    responses: {
      "200": jsonContent(schemas.FieldDefinition, "Approved"),
      ...problems(schemas.ProblemDetails, {
        "401": "Not authenticated",
        "403": "Forbidden",
        "404": "Not found",
        "409": "Invalid transition",
        "412": "Stale row_version",
        "422": "Validation failed",
      }),
    },
  });

  registry.registerPath({
    method: "post",
    path: "/api/field-definitions/{fieldId}/reject",
    operationId: "fieldDefinitionsReject",
    tags: ["standards"],
    summary: "Reject field definition",
    description:
      "proposed → rejected with reason. Requires If-Match and approve_field_standards.",
    request: {
      params: fieldIdParams,
      headers: ifMatchHeaderSchema,
      body: jsonBody(schemas.RejectFieldDefinitionBody),
    },
    responses: {
      "200": jsonContent(schemas.FieldDefinition, "Rejected"),
      ...problems(schemas.ProblemDetails, {
        "401": "Not authenticated",
        "403": "Forbidden",
        "404": "Not found",
        "409": "Invalid transition",
        "412": "Stale row_version",
        "422": "Validation failed",
      }),
    },
  });

  registry.registerPath({
    method: "post",
    path: "/api/field-definitions/{fieldId}/retire",
    operationId: "fieldDefinitionsRetire",
    tags: ["standards"],
    summary: "Retire field definition",
    description:
      "approved → retired. Requires If-Match and approve_field_standards.",
    request: { params: fieldIdParams, headers: ifMatchHeaderSchema },
    responses: {
      "200": jsonContent(schemas.FieldDefinition, "Retired"),
      ...problems(schemas.ProblemDetails, {
        "401": "Not authenticated",
        "403": "Forbidden",
        "404": "Not found",
        "409": "Invalid transition",
        "412": "Stale row_version",
        "422": "Validation failed",
      }),
    },
  });
}
