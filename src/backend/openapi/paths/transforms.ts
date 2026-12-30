import type { OpenAPIRegistry } from "@asteasolutions/zod-to-openapi";

import { jsonContent, problems } from "../helpers";
import type { RegisteredSchemas } from "../register-components";

export function registerTransformsPaths(
  registry: OpenAPIRegistry,
  schemas: RegisteredSchemas,
): void {
  registry.registerPath({
    method: "get",
    path: "/api/transforms",
    operationId: "transformsList",
    tags: ["processing"],
    summary: "List transform catalog",
    description:
      "Closed allowlist of transforms with input/output types and whether they run.",
    responses: {
      "200": jsonContent(schemas.TransformList, "Transforms catalog"),
      ...problems(schemas.ProblemDetails, {
        "401": "Not authenticated",
      }),
    },
  });
}
