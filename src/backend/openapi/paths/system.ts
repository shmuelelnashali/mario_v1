import type { OpenAPIRegistry } from "@asteasolutions/zod-to-openapi";

import { jsonContent, problems } from "../helpers";
import type { RegisteredSchemas } from "../register-components";

export function registerSystemPaths(
  registry: OpenAPIRegistry,
  schemas: RegisteredSchemas,
): void {
  registry.registerPath({
    method: "get",
    path: "/api/health",
    operationId: "systemHealth",
    tags: ["system"],
    summary: "Liveness probe",
    description: "Returns process health without checking deep dependencies.",
    security: [],
    responses: {
      "200": jsonContent(schemas.HealthResponse, "Service is alive"),
    },
  });

  registry.registerPath({
    method: "get",
    path: "/api/ready",
    operationId: "systemReady",
    tags: ["system"],
    summary: "Readiness probe",
    description: "Returns whether the service can accept traffic.",
    security: [],
    responses: {
      "200": jsonContent(schemas.ReadyResponse, "Service is ready"),
      ...problems(schemas.ProblemDetails, {
        "503": "Service is not ready",
      }),
    },
  });
}
