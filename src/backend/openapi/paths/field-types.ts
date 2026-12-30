import type { OpenAPIRegistry } from "@asteasolutions/zod-to-openapi";

import { jsonContent, problems } from "../helpers";
import type { RegisteredSchemas } from "../register-components";

export function registerFieldTypesPaths(
  registry: OpenAPIRegistry,
  schemas: RegisteredSchemas,
): void {
  registry.registerPath({
    method: "get",
    path: "/api/field-types",
    operationId: "fieldTypesOptions",
    tags: ["standards"],
    summary: "Field types catalog",
    description:
      "Lists data_type values, type_params keys per type, and the cast matrix for forms and validation.",
    responses: {
      "200": jsonContent(schemas.FieldTypesOptions, "Field types catalog"),
      ...problems(schemas.ProblemDetails, { "401": "Not authenticated" }),
    },
  });
}
