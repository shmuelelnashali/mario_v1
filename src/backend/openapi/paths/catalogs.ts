import type { OpenAPIRegistry } from "@asteasolutions/zod-to-openapi";
import { z } from "zod";

import {
  confirmStructureQuerySchema,
  ifMatchHeaderSchema,
  optionalIfMatchHeaderSchema,
  jsonBody,
  jsonContent,
  problems,
} from "../helpers";
import type { RegisteredSchemas } from "../register-components";

const includeArchivedQuerySchema = z.object({
  include_archived: z.enum(["true", "false"]).optional(),
});

export function registerCatalogsPaths(
  registry: OpenAPIRegistry,
  schemas: RegisteredSchemas,
): void {
  const catalogIdParams = z.object({ catalogId: z.string() });
  const catalogTableParams = z.object({
    catalogId: z.string(),
    tableId: z.string(),
  });

  registry.registerPath({
    method: "get",
    path: "/api/catalogs",
    operationId: "catalogsList",
    tags: ["catalogs"],
    summary: "List catalogs",
    description:
      "Super Admin sees all catalogs; others see catalogs linked via team membership. By default only active catalogs; set include_archived=true to include archived.",
    request: { query: includeArchivedQuerySchema },
    responses: {
      "200": jsonContent(schemas.CatalogListResponse, "Catalog list"),
      ...problems(schemas.ProblemDetails, { "401": "Not authenticated" }),
    },
  });

  registry.registerPath({
    method: "post",
    path: "/api/catalogs",
    operationId: "catalogsCreate",
    tags: ["catalogs"],
    summary: "Create catalog",
    description: "Super Admin only.",
    request: { body: jsonBody(schemas.CreateCatalogBody) },
    responses: {
      "201": jsonContent(schemas.Catalog, "Catalog created"),
      ...problems(schemas.ProblemDetails, {
        "401": "Not authenticated",
        "403": "Forbidden",
        "409": "Name conflict",
        "422": "Validation failed",
      }),
    },
  });

  registry.registerPath({
    method: "get",
    path: "/api/catalogs/{catalogId}",
    operationId: "catalogsGet",
    tags: ["catalogs"],
    summary: "Get catalog",
    description:
      "Returns a catalog the caller can access (active or archived).",
    request: { params: catalogIdParams },
    responses: {
      "200": jsonContent(schemas.Catalog, "Catalog"),
      ...problems(schemas.ProblemDetails, {
        "401": "Not authenticated",
        "403": "Forbidden",
        "404": "Not found",
      }),
    },
  });

  registry.registerPath({
    method: "patch",
    path: "/api/catalogs/{catalogId}",
    operationId: "catalogsPatch",
    tags: ["catalogs"],
    summary: "Update catalog",
    description:
      "Requires edit_catalog_schema. Requires If-Match with row_version (412 on stale). Active catalogs only.",
    request: {
      params: catalogIdParams,
      headers: ifMatchHeaderSchema,
      body: jsonBody(schemas.PatchCatalogBody),
    },
    responses: {
      "200": jsonContent(schemas.Catalog, "Updated catalog"),
      ...problems(schemas.ProblemDetails, {
        "401": "Not authenticated",
        "403": "Forbidden",
        "404": "Not found",
        "409": "Name conflict",
        "412": "Stale row_version",
        "422": "Validation failed",
      }),
    },
  });

  registry.registerPath({
    method: "delete",
    path: "/api/catalogs/{catalogId}",
    operationId: "catalogsDeleteEmpty",
    tags: ["catalogs"],
    summary: "Hard-delete empty catalog",
    description:
      "Super Admin only. Allowed only when the catalog has no tables and no team links and no datasets.",
    request: { params: catalogIdParams },
    responses: {
      "200": jsonContent(schemas.OkResponse, "Deleted"),
      ...problems(schemas.ProblemDetails, {
        "401": "Not authenticated",
        "403": "Forbidden",
        "404": "Not found",
        "409": "Catalog is not empty",
      }),
    },
  });

  registry.registerPath({
    method: "post",
    path: "/api/catalogs/{catalogId}/archive",
    operationId: "catalogsArchive",
    tags: ["catalogs"],
    summary: "Archive catalog",
    description:
      "Soft-delete (is_active=false). Requires edit_catalog_schema. Optional If-Match.",
    request: { params: catalogIdParams, headers: optionalIfMatchHeaderSchema },
    responses: {
      "200": jsonContent(schemas.OkResponse, "Archived"),
      ...problems(schemas.ProblemDetails, {
        "401": "Not authenticated",
        "403": "Forbidden",
        "404": "Not found",
        "412": "Stale row_version",
      }),
    },
  });

  registry.registerPath({
    method: "get",
    path: "/api/catalogs/{catalogId}/tables",
    operationId: "catalogTablesList",
    tags: ["catalogs"],
    summary: "List target tables",
    description:
      "Lists target tables for the catalog. By default only active; set include_archived=true to include archived.",
    request: { params: catalogIdParams, query: includeArchivedQuerySchema },
    responses: {
      "200": jsonContent(schemas.CatalogTableListResponse, "Tables"),
      ...problems(schemas.ProblemDetails, {
        "401": "Not authenticated",
        "403": "Forbidden",
        "404": "Not found",
      }),
    },
  });

  registry.registerPath({
    method: "post",
    path: "/api/catalogs/{catalogId}/tables",
    operationId: "catalogTablesCreate",
    tags: ["catalogs"],
    summary: "Create target table",
    description:
      "Requires edit_catalog_schema on the catalog. If the catalog has datasets, fails with 409 (`confirm_structure_change`) unless confirm_structure_change=true.",
    request: {
      params: catalogIdParams,
      query: confirmStructureQuerySchema,
      body: jsonBody(schemas.CreateCatalogTableBody),
    },
    responses: {
      "201": jsonContent(schemas.CatalogTable, "Table created"),
      ...problems(schemas.ProblemDetails, {
        "401": "Not authenticated",
        "403": "Forbidden",
        "404": "Not found",
        "409": "Name conflict",
        "422": "Validation failed",
      }),
    },
  });

  registry.registerPath({
    method: "patch",
    path: "/api/catalogs/{catalogId}/tables/{tableId}",
    operationId: "catalogTablesPatch",
    tags: ["catalogs"],
    summary: "Update target table",
    description:
      "Requires edit_catalog_schema. Requires If-Match with row_version.",
    request: {
      params: catalogTableParams,
      headers: ifMatchHeaderSchema,
      body: jsonBody(schemas.PatchCatalogTableBody),
    },
    responses: {
      "200": jsonContent(schemas.CatalogTable, "Updated table"),
      ...problems(schemas.ProblemDetails, {
        "401": "Not authenticated",
        "403": "Forbidden",
        "404": "Not found",
        "409": "Name conflict",
        "412": "Stale row_version",
        "422": "Validation failed",
      }),
    },
  });

  registry.registerPath({
    method: "delete",
    path: "/api/catalogs/{catalogId}/tables/{tableId}",
    operationId: "catalogTablesArchive",
    tags: ["catalogs"],
    summary: "Archive target table",
    description: "Soft-delete (is_active=false). Optional If-Match.",
    request: {
      params: catalogTableParams,
      headers: optionalIfMatchHeaderSchema,
    },
    responses: {
      "200": jsonContent(schemas.OkResponse, "Archived"),
      ...problems(schemas.ProblemDetails, {
        "401": "Not authenticated",
        "403": "Forbidden",
        "404": "Not found",
        "412": "Stale row_version",
      }),
    },
  });
}
