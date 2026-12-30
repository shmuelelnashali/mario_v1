import type { OpenAPIRegistry } from "@asteasolutions/zod-to-openapi";
import { z } from "zod";

import {
  ifMatchHeaderSchema,
  jsonBody,
  jsonContent,
  problems,
} from "../helpers";
import type { RegisteredSchemas } from "../register-components";

const actionQuery = z
  .enum(["fill", "check"])
  .optional()
  .describe("Only rules of this action.");

export function registerRulesPaths(
  registry: OpenAPIRegistry,
  schemas: RegisteredSchemas,
): void {
  const ruleIdParams = z.object({ ruleId: z.string() });
  const catalogParams = z.object({ catalogId: z.string() });
  const fieldRuleParams = catalogParams.extend({ id: z.string() });
  const routeParams = catalogParams.extend({ id: z.string() });
  const problem = schemas.ProblemDetails;

  registry.registerPath({
    method: "get",
    path: "/api/rules",
    operationId: "rulesList",
    tags: ["rules"],
    summary: "List library rules",
    description:
      "Global rule library: checks (required / range / regex / transform) and transform fills.",
    request: { query: z.object({ action: actionQuery }) },
    responses: {
      "200": jsonContent(schemas.RuleListResponse, "Rules"),
      ...problems(problem, { "401": "Not authenticated" }),
    },
  });

  registry.registerPath({
    method: "post",
    path: "/api/rules",
    operationId: "rulesCreate",
    tags: ["rules"],
    summary: "Create library rule",
    description:
      "Requires edit_catalog_schema on at least one accessible catalog. The shared `required` rule is unique: creating it again returns the existing rule (200).",
    request: { body: jsonBody(schemas.CreateRuleBody) },
    responses: {
      "200": jsonContent(schemas.Rule, "Existing shared required rule"),
      "201": jsonContent(schemas.Rule, "Created"),
      ...problems(problem, {
        "401": "Not authenticated",
        "403": "Forbidden",
        "409": "Name conflict",
        "422": "Validation failed",
      }),
    },
  });

  registry.registerPath({
    method: "get",
    path: "/api/rules/{ruleId}",
    operationId: "rulesGet",
    tags: ["rules"],
    summary: "Get library rule",
    description: "Returns one global library rule by id.",
    request: { params: ruleIdParams },
    responses: {
      "200": jsonContent(schemas.Rule, "Rule"),
      ...problems(problem, {
        "401": "Not authenticated",
        "404": "Not found",
      }),
    },
  });

  registry.registerPath({
    method: "patch",
    path: "/api/rules/{ruleId}",
    operationId: "rulesPatch",
    tags: ["rules"],
    summary: "Patch library rule",
    description:
      "Requires If-Match. approve_field_standards, or edit_catalog_schema on every catalog that links the rule. `action` and `type` cannot change.",
    request: {
      params: ruleIdParams,
      headers: ifMatchHeaderSchema,
      body: jsonBody(schemas.PatchRuleBody),
    },
    responses: {
      "200": jsonContent(schemas.Rule, "Updated"),
      ...problems(problem, {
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
    path: "/api/rules/{ruleId}",
    operationId: "rulesDelete",
    tags: ["rules"],
    summary: "Delete library rule",
    description: "Fails with 409 while field rules still use the rule.",
    request: { params: ruleIdParams },
    responses: {
      "200": jsonContent(schemas.OkResponse, "Deleted"),
      ...problems(problem, {
        "401": "Not authenticated",
        "403": "Forbidden",
        "404": "Not found",
        "409": "Rule still linked",
      }),
    },
  });

  registry.registerPath({
    method: "post",
    path: "/api/rules/{ruleId}/copy",
    operationId: "rulesCopy",
    tags: ["rules"],
    summary: "Copy library rule",
    description:
      "Creates a new global rule with a unique name derived from the source.",
    request: { params: ruleIdParams },
    responses: {
      "201": jsonContent(schemas.Rule, "Copied rule"),
      ...problems(problem, {
        "401": "Not authenticated",
        "403": "Forbidden",
        "404": "Not found",
        "409": "Name conflict",
      }),
    },
  });

  registry.registerPath({
    method: "get",
    path: "/api/catalogs/{catalogId}/field-rules",
    operationId: "fieldRulesList",
    tags: ["rules"],
    summary: "List field rules",
    description:
      "Fills and checks of the catalog. Optional filters: `action`, `table_id` (target table), `table_field_id`.",
    request: {
      params: catalogParams,
      query: z.object({
        action: actionQuery,
        table_id: z.string().optional(),
        table_field_id: z.string().optional(),
      }),
    },
    responses: {
      "200": jsonContent(schemas.FieldRuleListResponse, "Field rules"),
      ...problems(problem, {
        "401": "Not authenticated",
        "403": "Forbidden",
        "404": "Not found",
      }),
    },
  });

  registry.registerPath({
    method: "post",
    path: "/api/catalogs/{catalogId}/field-rules",
    operationId: "fieldRulesCreate",
    tags: ["rules"],
    summary: "Create field rule",
    description:
      "Requires edit_catalog_schema. A fill uses a library transform (`source_kind = rule`) or an inline source; a check uses a library check rule.",
    request: {
      params: catalogParams,
      body: jsonBody(schemas.CreateFieldRuleBody),
    },
    responses: {
      "201": jsonContent(schemas.FieldRule, "Created"),
      ...problems(problem, {
        "401": "Not authenticated",
        "403": "Forbidden",
        "404": "Not found",
        "422": "Validation failed",
      }),
    },
  });

  registry.registerPath({
    method: "get",
    path: "/api/catalogs/{catalogId}/field-rules/{id}",
    operationId: "fieldRulesGet",
    tags: ["rules"],
    summary: "Get field rule",
    description: "Returns one field rule of the catalog.",
    request: { params: fieldRuleParams },
    responses: {
      "200": jsonContent(schemas.FieldRule, "Field rule"),
      ...problems(problem, {
        "401": "Not authenticated",
        "403": "Forbidden",
        "404": "Not found",
      }),
    },
  });

  registry.registerPath({
    method: "patch",
    path: "/api/catalogs/{catalogId}/field-rules/{id}",
    operationId: "fieldRulesPatch",
    tags: ["rules"],
    summary: "Patch field rule",
    description:
      "Requires If-Match and edit_catalog_schema. `action`, `table_field_id` and `source_kind` cannot change.",
    request: {
      params: fieldRuleParams,
      headers: ifMatchHeaderSchema,
      body: jsonBody(schemas.PatchFieldRuleBody),
    },
    responses: {
      "200": jsonContent(schemas.FieldRule, "Updated"),
      ...problems(problem, {
        "401": "Not authenticated",
        "403": "Forbidden",
        "404": "Not found",
        "412": "Stale row_version",
        "422": "Validation failed",
      }),
    },
  });

  registry.registerPath({
    method: "delete",
    path: "/api/catalogs/{catalogId}/field-rules/{id}",
    operationId: "fieldRulesDelete",
    tags: ["rules"],
    summary: "Delete field rule",
    description: "Requires edit_catalog_schema.",
    request: { params: fieldRuleParams },
    responses: {
      "200": jsonContent(schemas.OkResponse, "Deleted"),
      ...problems(problem, {
        "401": "Not authenticated",
        "403": "Forbidden",
        "404": "Not found",
      }),
    },
  });

  registry.registerPath({
    method: "get",
    path: "/api/catalogs/{catalogId}/table-routes",
    operationId: "tableRoutesList",
    tags: ["rules"],
    summary: "List table routes",
    description:
      "Ordered by rank. The first active route whose conditions match a row sets its target table.",
    request: { params: catalogParams },
    responses: {
      "200": jsonContent(schemas.TableRouteListResponse, "Table routes"),
      ...problems(problem, {
        "401": "Not authenticated",
        "403": "Forbidden",
        "404": "Not found",
      }),
    },
  });

  registry.registerPath({
    method: "post",
    path: "/api/catalogs/{catalogId}/table-routes",
    operationId: "tableRoutesCreate",
    tags: ["rules"],
    summary: "Create table route",
    description: "Requires edit_catalog_schema.",
    request: {
      params: catalogParams,
      body: jsonBody(schemas.CreateTableRouteBody),
    },
    responses: {
      "201": jsonContent(schemas.TableRoute, "Created"),
      ...problems(problem, {
        "401": "Not authenticated",
        "403": "Forbidden",
        "404": "Not found",
        "422": "Validation failed",
      }),
    },
  });

  registry.registerPath({
    method: "get",
    path: "/api/catalogs/{catalogId}/table-routes/{id}",
    operationId: "tableRoutesGet",
    tags: ["rules"],
    summary: "Get table route",
    description: "Returns one table route of the catalog.",
    request: { params: routeParams },
    responses: {
      "200": jsonContent(schemas.TableRoute, "Table route"),
      ...problems(problem, {
        "401": "Not authenticated",
        "403": "Forbidden",
        "404": "Not found",
      }),
    },
  });

  registry.registerPath({
    method: "patch",
    path: "/api/catalogs/{catalogId}/table-routes/{id}",
    operationId: "tableRoutesPatch",
    tags: ["rules"],
    summary: "Patch table route",
    description: "Requires If-Match and edit_catalog_schema.",
    request: {
      params: routeParams,
      headers: ifMatchHeaderSchema,
      body: jsonBody(schemas.PatchTableRouteBody),
    },
    responses: {
      "200": jsonContent(schemas.TableRoute, "Updated"),
      ...problems(problem, {
        "401": "Not authenticated",
        "403": "Forbidden",
        "404": "Not found",
        "412": "Stale row_version",
        "422": "Validation failed",
      }),
    },
  });

  registry.registerPath({
    method: "delete",
    path: "/api/catalogs/{catalogId}/table-routes/{id}",
    operationId: "tableRoutesDelete",
    tags: ["rules"],
    summary: "Delete table route",
    description: "Requires edit_catalog_schema.",
    request: { params: routeParams },
    responses: {
      "200": jsonContent(schemas.OkResponse, "Deleted"),
      ...problems(problem, {
        "401": "Not authenticated",
        "403": "Forbidden",
        "404": "Not found",
      }),
    },
  });
}
