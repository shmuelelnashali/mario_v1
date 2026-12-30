import type { OpenAPIRegistry } from "@asteasolutions/zod-to-openapi";
import { z } from "zod";

import {
  confirmStructureQuerySchema,
  ifMatchHeaderSchema,
  jsonBody,
  jsonContent,
  problems,
} from "../helpers";
import type { RegisteredSchemas } from "../register-components";

export function registerCatalogStandardPaths(
  registry: OpenAPIRegistry,
  schemas: RegisteredSchemas,
): void {
  const catalogParams = z.object({ catalogId: z.string() });
  const fieldParams = z.object({
    catalogId: z.string(),
    fieldId: z.string(),
  });
  const valueParams = z.object({
    catalogId: z.string(),
    fieldId: z.string(),
    valueId: z.string(),
  });
  const nodeParams = z.object({
    catalogId: z.string(),
    fieldId: z.string(),
    nodeId: z.string(),
  });

  registry.registerPath({
    method: "get",
    path: "/api/catalogs/{catalogId}/fields",
    operationId: "catalogStandardFieldsList",
    tags: ["standards"],
    summary: "List table fields in a catalog",
    description: "List table fields in a catalog.",
    request: {
      params: catalogParams,
      query: z.object({ catalog_table_id: z.string().optional() }),
    },
    responses: {
      "200": jsonContent(schemas.TableFieldListResponse, "Fields"),
      ...problems(schemas.ProblemDetails, {
        "401": "Not authenticated",
        "403": "Forbidden",
        "404": "Not found",
      }),
    },
  });

  registry.registerPath({
    method: "post",
    path: "/api/catalogs/{catalogId}/fields",
    operationId: "catalogStandardFieldsCreate",
    tags: ["standards"],
    summary: "Add table field",
    description:
      "Add table field. If the catalog has datasets, fails with 409 (`confirm_structure_change`) unless confirm_structure_change=true.",
    request: {
      params: catalogParams,
      query: confirmStructureQuerySchema,
      body: jsonBody(schemas.CreateTableFieldBody),
    },
    responses: {
      "201": jsonContent(schemas.TableField, "Created"),
      ...problems(schemas.ProblemDetails, {
        "401": "Not authenticated",
        "403": "Forbidden",
        "404": "Not found",
        "409": "Conflict",
        "422": "Validation failed",
      }),
    },
  });

  registry.registerPath({
    method: "patch",
    path: "/api/catalogs/{catalogId}/fields/{fieldId}",
    operationId: "catalogStandardFieldsPatch",
    tags: ["standards"],
    summary: "Patch table field",
    description: "Patch table field.",
    request: {
      params: fieldParams,
      query: confirmStructureQuerySchema,
      headers: ifMatchHeaderSchema,
      body: jsonBody(schemas.PatchTableFieldBody),
    },
    responses: {
      "200": jsonContent(schemas.TableField, "Updated"),
      ...problems(schemas.ProblemDetails, {
        "401": "Not authenticated",
        "403": "Forbidden",
        "404": "Not found",
        "409": "Conflict",
        "412": "Stale write",
        "422": "Validation failed",
      }),
    },
  });

  registry.registerPath({
    method: "delete",
    path: "/api/catalogs/{catalogId}/fields/{fieldId}",
    operationId: "catalogStandardFieldsDelete",
    tags: ["standards"],
    summary: "Delete table field",
    description: "Delete table field. Requires If-Match with row_version.",
    request: {
      params: fieldParams,
      query: confirmStructureQuerySchema,
      headers: ifMatchHeaderSchema,
    },
    responses: {
      "200": jsonContent(schemas.OkResponse, "Deleted"),
      ...problems(schemas.ProblemDetails, {
        "401": "Not authenticated",
        "403": "Forbidden",
        "404": "Not found",
        "409": "Conflict",
        "412": "Stale write",
      }),
    },
  });

  registry.registerPath({
    method: "get",
    path: "/api/catalogs/{catalogId}/fields/{fieldId}/values",
    operationId: "catalogStandardValuesList",
    tags: ["standards"],
    summary: "List values for a table field",
    description: "List values for a table field.",
    request: { params: fieldParams },
    responses: {
      "200": jsonContent(schemas.TableFieldValueListResponse, "Values"),
      ...problems(schemas.ProblemDetails, {
        "401": "Not authenticated",
        "403": "Forbidden",
        "404": "Not found",
      }),
    },
  });

  registry.registerPath({
    method: "post",
    path: "/api/catalogs/{catalogId}/fields/{fieldId}/values",
    operationId: "catalogStandardValuesCreate",
    tags: ["standards"],
    summary: "Add value to field",
    description: "Add value to field.",
    request: {
      params: fieldParams,
      body: jsonBody(schemas.CreateTableFieldValueBody),
    },
    responses: {
      "201": jsonContent(schemas.TableFieldValue, "Created"),
      ...problems(schemas.ProblemDetails, {
        "401": "Not authenticated",
        "403": "Forbidden",
        "404": "Not found",
        "409": "Conflict",
        "422": "Validation failed",
      }),
    },
  });

  registry.registerPath({
    method: "patch",
    path: "/api/catalogs/{catalogId}/fields/{fieldId}/values/{valueId}",
    operationId: "catalogStandardValuesPatch",
    tags: ["standards"],
    summary: "Patch value on field",
    description: "Patch value on field.",
    request: {
      params: valueParams,
      headers: ifMatchHeaderSchema,
      body: jsonBody(schemas.PatchTableFieldValueBody),
    },
    responses: {
      "200": jsonContent(schemas.TableFieldValue, "Updated"),
      ...problems(schemas.ProblemDetails, {
        "401": "Not authenticated",
        "403": "Forbidden",
        "404": "Not found",
        "409": "Conflict",
        "412": "Stale write",
        "422": "Validation failed",
      }),
    },
  });

  registry.registerPath({
    method: "delete",
    path: "/api/catalogs/{catalogId}/fields/{fieldId}/values/{valueId}",
    operationId: "catalogStandardValuesDelete",
    tags: ["standards"],
    summary: "Delete value from field",
    description: "Delete value from field. Requires If-Match with row_version.",
    request: { params: valueParams, headers: ifMatchHeaderSchema },
    responses: {
      "200": jsonContent(schemas.OkResponse, "Deleted"),
      ...problems(schemas.ProblemDetails, {
        "401": "Not authenticated",
        "403": "Forbidden",
        "404": "Not found",
        "412": "Stale write",
      }),
    },
  });

  registry.registerPath({
    method: "get",
    path: "/api/catalogs/{catalogId}/fields/{fieldId}/nodes",
    operationId: "catalogStandardNodesList",
    tags: ["standards"],
    summary: "List hierarchy nodes for a table field",
    description: "List hierarchy nodes for a table field.",
    request: { params: fieldParams },
    responses: {
      "200": jsonContent(schemas.TableFieldNodeListResponse, "Nodes"),
      ...problems(schemas.ProblemDetails, {
        "401": "Not authenticated",
        "403": "Forbidden",
        "404": "Not found",
      }),
    },
  });

  registry.registerPath({
    method: "post",
    path: "/api/catalogs/{catalogId}/fields/{fieldId}/nodes",
    operationId: "catalogStandardNodesCreate",
    tags: ["standards"],
    summary: "Add hierarchy node to field",
    description: "Add hierarchy node to field.",
    request: {
      params: fieldParams,
      body: jsonBody(schemas.CreateTableFieldNodeBody),
    },
    responses: {
      "201": jsonContent(schemas.TableFieldNode, "Created"),
      ...problems(schemas.ProblemDetails, {
        "401": "Not authenticated",
        "403": "Forbidden",
        "404": "Not found",
        "409": "Conflict",
        "422": "Validation failed",
      }),
    },
  });

  registry.registerPath({
    method: "patch",
    path: "/api/catalogs/{catalogId}/fields/{fieldId}/nodes/{nodeId}",
    operationId: "catalogStandardNodesPatch",
    tags: ["standards"],
    summary: "Patch hierarchy node on field",
    description: "Patch hierarchy node on field.",
    request: {
      params: nodeParams,
      headers: ifMatchHeaderSchema,
      body: jsonBody(schemas.PatchTableFieldNodeBody),
    },
    responses: {
      "200": jsonContent(schemas.TableFieldNode, "Updated"),
      ...problems(schemas.ProblemDetails, {
        "401": "Not authenticated",
        "403": "Forbidden",
        "404": "Not found",
        "409": "Conflict",
        "412": "Stale write",
        "422": "Validation failed",
      }),
    },
  });

  registry.registerPath({
    method: "delete",
    path: "/api/catalogs/{catalogId}/fields/{fieldId}/nodes/{nodeId}",
    operationId: "catalogStandardNodesDelete",
    tags: ["standards"],
    summary: "Delete hierarchy node from field",
    description:
      "Delete hierarchy node from field. Requires If-Match with row_version.",
    request: { params: nodeParams, headers: ifMatchHeaderSchema },
    responses: {
      "200": jsonContent(schemas.OkResponse, "Deleted"),
      ...problems(schemas.ProblemDetails, {
        "401": "Not authenticated",
        "403": "Forbidden",
        "404": "Not found",
        "412": "Stale write",
      }),
    },
  });

  registry.registerPath({
    method: "get",
    path: "/api/catalogs/{catalogId}/options",
    operationId: "catalogStandardOptions",
    tags: ["standards"],
    summary: "Filtered hierarchy options",
    description:
      "With catalog_table_id: options for that table. Without: union of options across the catalog's tables. parents must be a JSON object of field_key→code (invalid JSON → 422).",
    request: {
      params: catalogParams,
      query: z.object({
        field_key: z.string(),
        catalog_table_id: z.string().optional(),
        parents: z.string().optional(),
      }),
    },
    responses: {
      "200": jsonContent(schemas.HierarchyOptionsResponse, "Options"),
      ...problems(schemas.ProblemDetails, {
        "401": "Not authenticated",
        "403": "Forbidden",
        "404": "Not found",
        "422": "Validation failed",
      }),
    },
  });
}
