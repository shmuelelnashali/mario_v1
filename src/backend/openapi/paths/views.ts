import type { OpenAPIRegistry } from "@asteasolutions/zod-to-openapi";
import { z } from "zod";

import { jsonBody, jsonContent, problems } from "../helpers";
import type { RegisteredSchemas } from "../register-components";

export function registerViewsPaths(
  registry: OpenAPIRegistry,
  schemas: RegisteredSchemas,
): void {
  const catalogParams = z.object({ catalogId: z.string() });
  const viewParams = catalogParams.extend({ viewId: z.string() });
  const versionParams = viewParams.extend({ versionId: z.string() });

  registry.registerPath({
    method: "get",
    path: "/api/catalogs/{catalogId}/views",
    operationId: "catalogViewsList",
    tags: ["standards"],
    summary: "List catalog VIEW queries",
    description:
      "Lists catalog VIEW queries, each represented by its latest version.",
    request: { params: catalogParams },
    responses: {
      "200": jsonContent(schemas.CatalogViewListResponse, "Views"),
      ...problems(schemas.ProblemDetails, {
        "401": "Not authenticated",
        "403": "Forbidden",
        "404": "Not found",
      }),
    },
  });

  registry.registerPath({
    method: "post",
    path: "/api/catalogs/{catalogId}/views/sql",
    operationId: "catalogViewsGenerateSql",
    tags: ["standards"],
    summary: "Generate VIEW query SQL",
    description:
      "Builds CREATE VIEW text from the selected catalog tables and fields. Does not run the statement against SDE.",
    request: {
      params: catalogParams,
      body: jsonBody(schemas.GenerateCatalogViewSqlBody),
    },
    responses: {
      "200": jsonContent(
        schemas.GenerateCatalogViewSqlResponse,
        "Generated SQL",
      ),
      ...problems(schemas.ProblemDetails, {
        "401": "Not authenticated",
        "403": "Forbidden",
        "404": "Not found",
        "422": "Validation failed",
      }),
    },
  });

  registry.registerPath({
    method: "post",
    path: "/api/catalogs/{catalogId}/views",
    operationId: "catalogViewsSave",
    tags: ["standards"],
    summary: "Save a new VIEW query version",
    description:
      "Appends a new version to the query group named `name`, creating the group when it does not exist. Earlier versions stay unchanged. `sql_text` must start with CREATE VIEW and name the same object. Returns the query with the new version as `latest_version`. Validation failures carry stable codes in `errors[].message`.",
    request: {
      params: catalogParams,
      body: jsonBody(schemas.SaveCatalogViewBody),
    },
    responses: {
      "201": jsonContent(schemas.CatalogView, "Created"),
      ...problems(schemas.ProblemDetails, {
        "401": "Not authenticated",
        "403": "Forbidden",
        "404": "Not found",
        "422": "Validation failed",
      }),
    },
  });

  registry.registerPath({
    method: "get",
    path: "/api/catalogs/{catalogId}/views/{viewId}/versions",
    operationId: "catalogViewVersionsList",
    tags: ["standards"],
    summary: "List VIEW query versions",
    description: "Lists versions of one VIEW query from newest to oldest.",
    request: { params: viewParams },
    responses: {
      "200": jsonContent(
        schemas.CatalogViewVersionListResponse,
        "View versions",
      ),
      ...problems(schemas.ProblemDetails, {
        "401": "Not authenticated",
        "403": "Forbidden",
        "404": "Not found",
      }),
    },
  });

  registry.registerPath({
    method: "get",
    path: "/api/catalogs/{catalogId}/views/{viewId}/versions/{versionId}",
    operationId: "catalogViewVersionsGet",
    tags: ["standards"],
    summary: "Get VIEW query version",
    description: "Returns one saved version of a VIEW query.",
    request: { params: versionParams },
    responses: {
      "200": jsonContent(schemas.CatalogViewVersion, "View version"),
      ...problems(schemas.ProblemDetails, {
        "401": "Not authenticated",
        "403": "Forbidden",
        "404": "Not found",
      }),
    },
  });

  registry.registerPath({
    method: "delete",
    path: "/api/catalogs/{catalogId}/views/{viewId}/versions/{versionId}",
    operationId: "catalogViewVersionsDelete",
    tags: ["standards"],
    summary: "Delete VIEW query version",
    description:
      "Deletes one saved version of a VIEW query. Other versions stay unchanged. Deleting the last remaining version removes the query.",
    request: { params: versionParams },
    responses: {
      "200": jsonContent(schemas.OkResponse, "Deleted"),
      ...problems(schemas.ProblemDetails, {
        "401": "Not authenticated",
        "403": "Forbidden",
        "404": "Not found",
      }),
    },
  });
}
