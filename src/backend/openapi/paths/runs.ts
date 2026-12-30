import type { OpenAPIRegistry } from "@asteasolutions/zod-to-openapi";
import { z } from "zod";

import {
  idempotencyKeyHeaderSchema,
  jsonBody,
  jsonContent,
  problems,
} from "../helpers";
import type { RegisteredSchemas } from "../register-components";

export function registerRunsPaths(
  registry: OpenAPIRegistry,
  schemas: RegisteredSchemas,
): void {
  const runParams = z.object({ runId: z.string() });
  const runErrors = problems(schemas.ProblemDetails, {
    "401": "Not authenticated",
    "404": "Run not found",
  });

  registry.registerPath({
    method: "get",
    path: "/api/runs/{runId}",
    operationId: "getRun",
    tags: ["runs"],
    summary: "Get a run",
    description:
      "Status and progress of a run, for its creator or a viewer of its Dataset.",
    request: { params: runParams },
    responses: {
      "200": jsonContent(schemas.RunResponse, "Run"),
      ...runErrors,
    },
  });

  registry.registerPath({
    method: "get",
    path: "/api/runs/{runId}/events",
    operationId: "streamRunEvents",
    tags: ["runs"],
    summary: "Stream run progress",
    description: "Server-sent events until the run reaches a final status.",
    request: { params: runParams },
    responses: {
      "200": {
        description: "Event stream",
        content: { "text/event-stream": { schema: z.string() } },
      },
      ...runErrors,
    },
  });

  registry.registerPath({
    method: "post",
    path: "/api/runs/{runId}/cancel",
    operationId: "cancelRun",
    tags: ["runs"],
    summary: "Request cancellation",
    description: "Asks the run to stop at its next checkpoint.",
    request: { params: runParams },
    responses: {
      "200": jsonContent(schemas.RunResponse, "Run"),
      ...runErrors,
    },
  });

  const startRun = (input: {
    path: string;
    operationId: string;
    summary: string;
    description: string;
    /** The request body; null for a run that takes none. */
    body?: z.ZodType | null;
  }) => {
    registry.registerPath({
      method: "post",
      path: input.path,
      operationId: input.operationId,
      tags: ["rules"],
      summary: input.summary,
      description: input.description,
      request: {
        params: z.object({ datasetId: z.string() }),
        ...(input.body === null
          ? {}
          : { body: jsonBody(input.body ?? schemas.SuggestionRunBody) }),
        headers: idempotencyKeyHeaderSchema,
      },
      responses: {
        "202": jsonContent(schemas.RunResponse, "Run accepted"),
        "200": jsonContent(schemas.RunResponse, "Idempotent replay"),
        ...problems(schemas.ProblemDetails, {
          "401": "Not authenticated",
          "403": "Forbidden",
          "404": "Not found",
          "409": "A run is active, or the key belongs to another request",
          "422": "Validation failed",
        }),
      },
    });
  };

  startRun({
    path: "/api/datasets/{datasetId}/suggestions/table-assignment",
    operationId: "suggestionsTableAssignment",
    summary: "Start table-assignment run",
    description:
      "Assigns one target table to unassigned unsent rows (first matching rank wins).",
  });
  startRun({
    path: "/api/datasets/{datasetId}/suggestions/column-suggestion",
    operationId: "suggestionsColumnSuggestion",
    summary: "Start column-suggestion run",
    description:
      "Copies/transforms values from source columns into work fields by rank.",
  });
  startRun({
    path: "/api/datasets/{datasetId}/suggestions/value-suggestion",
    operationId: "suggestionsValueSuggestion",
    summary: "Start value-suggestion run",
    description: "Fills value/bool rules including unassigned union semantics.",
  });
  startRun({
    path: "/api/datasets/{datasetId}/suggestions/column-fill",
    operationId: "suggestionsColumnFill",
    summary: "Start column-fill run",
    description:
      "Fills one enrichment column from a chosen raw column, on the rows of one target table (`target_table_id`) or of every table that fills the column from a raw column plus the rows not yet assigned. The choice is recorded as the Dataset's column mapping: a row that joins one of those tables later gets the raw value too.",
    body: schemas.ColumnFillBody,
  });

  registry.registerPath({
    method: "get",
    path: "/api/datasets/{datasetId}/suggestions/column-mappings",
    operationId: "suggestionsColumnMappings",
    tags: ["rules"],
    summary: "List the Dataset's column mappings",
    description:
      "Which raw column fills which enrichment column, per target table, as the column fills recorded it. A row that joins a table gets that table's mappings.",
    request: { params: z.object({ datasetId: z.string() }) },
    responses: {
      "200": jsonContent(schemas.ColumnMappingList, "Column mappings"),
      ...problems(schemas.ProblemDetails, {
        "401": "Not authenticated",
        "403": "Forbidden",
        "404": "Dataset not found",
      }),
    },
  });

  registry.registerPath({
    method: "get",
    path: "/api/datasets/{datasetId}/validation/state",
    operationId: "datasetValidationState",
    tags: ["rules"],
    summary: "Get work-row validation state",
    description:
      "Whether the validation results stored on the Dataset's work rows match its catalog's current rules, and the validate run in progress, if any. The processing page starts a validation run when they are stale.",
    request: { params: z.object({ datasetId: z.string() }) },
    responses: {
      "200": jsonContent(schemas.ValidationState, "Validation state"),
      ...problems(schemas.ProblemDetails, {
        "401": "Not authenticated",
        "403": "Not allowed",
        "404": "Dataset not found",
      }),
    },
  });
  startRun({
    path: "/api/datasets/{datasetId}/validation/run",
    operationId: "datasetValidationRun",
    summary: "Start work-row validation run",
    description:
      "Re-checks every row of the Dataset and stores each row's failed checks on the work row (validation_issues), where the grids read them: the system checks of an assigned row (type, geometry via PostGIS, allowed list value), the catalog's check rules (a row with no table yet against each table on its own), and a warning when a table route points an assigned row to another table. The run's result is a ValidationRunResult.",
    body: null,
  });
}
