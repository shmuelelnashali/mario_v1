import type { OpenAPIRegistry } from "@asteasolutions/zod-to-openapi";
import { z } from "zod";

import {
  idempotencyKeyHeaderSchema,
  ifMatchHeaderSchema,
  jsonBody,
  jsonContent,
  problems,
} from "../helpers";
import type { RegisteredSchemas } from "../register-components";
import { datasetOptionsQuerySchema } from "@/modules/datasets/schemas";
import { registerDatasetViewingPaths } from "./dataset-viewing";

export function registerDatasetsPaths(
  registry: OpenAPIRegistry,
  schemas: RegisteredSchemas,
): void {
  const datasetParams = z.object({ datasetId: z.string() });

  registerDatasetViewingPaths(registry, schemas);

  const rowAction = (input: {
    path: string;
    operationId: string;
    summary: string;
    description: string;
    body: keyof RegisteredSchemas;
    /** What a 409 means, for an action that has one. */
    conflict?: string;
    /** The action happens once per `Idempotency-Key`. */
    isIdempotent?: boolean;
  }) => {
    registry.registerPath({
      method: "post",
      path: input.path,
      operationId: input.operationId,
      tags: ["datasets"],
      summary: input.summary,
      description: input.description,
      request: {
        params: datasetParams,
        body: jsonBody(schemas[input.body]),
        ...(input.isIdempotent ? { headers: idempotencyKeyHeaderSchema } : {}),
      },
      responses: {
        "200": jsonContent(schemas.RowActionResult, "Action counters"),
        ...problems(schemas.ProblemDetails, {
          "401": "Not authenticated",
          "403": "Forbidden",
          "404": "Not found",
          ...(input.conflict ? { "409": input.conflict } : {}),
          "422": "Validation failed",
        }),
      },
    });
  };

  rowAction({
    path: "/api/datasets/{datasetId}/rows/set-target-table",
    operationId: "datasetsRowsSetTargetTable",
    summary: "Set or clear target table",
    description:
      "Changes target_table_id for unsent selected rows (null clears assignment).",
    body: "SetTargetTableBody",
  });
  rowAction({
    path: "/api/datasets/{datasetId}/rows/remove",
    operationId: "datasetsRowsRemove",
    summary: "Remove duplicate work rows",
    description: "Deletes copies only (instance_no > 0) that were not sent.",
    body: "RowSelectionBody",
  });
  rowAction({
    path: "/api/datasets/{datasetId}/rows/duplicate",
    operationId: "datasetsRowsDuplicate",
    summary: "Duplicate work rows",
    description:
      "Creates the next instance_no copy for each selected unsent row.",
    body: "RowSelectionBody",
  });
  rowAction({
    path: "/api/datasets/{datasetId}/rows/duplicate-line-end",
    operationId: "datasetsRowsDuplicateLineEnd",
    summary: "Duplicate with line-end point",
    description:
      "Like duplicate, replacing a WKT field with the line end point.",
    body: "DuplicateLineEndBody",
  });
  rowAction({
    path: "/api/datasets/{datasetId}/rows/approve",
    operationId: "datasetsRowsApprove",
    summary: "Approve sent rows",
    description:
      "Needs the `publish` permission on the Dataset's catalog. Rows that were not sent, or are approved already, are skipped; so are rows with an empty field, counted in `details.incomplete`. The approved rows form a Commit (`commit_id`), which the publish worker writes to the external target. A repeated key gets the first answer again.",
    body: "RowSelectionBody",
    isIdempotent: true,
    conflict: "The key belongs to another request",
  });
  rowAction({
    path: "/api/datasets/{datasetId}/rows/send",
    operationId: "datasetsRowsSend",
    summary: "Send rows to approval",
    description:
      "Sends the rows whose every field is filled; the others are skipped. Until it is withdrawn or returned, only the team lead can edit a sent row.",
    body: "RowSelectionBody",
  });
  rowAction({
    path: "/api/datasets/{datasetId}/rows/withdraw",
    operationId: "datasetsRowsWithdraw",
    summary: "Take sent rows back",
    description:
      "Needs `update_table`. The rows can be edited again; rows that were not sent, or are approved already, are skipped.",
    body: "RowSelectionBody",
  });
  rowAction({
    path: "/api/datasets/{datasetId}/rows/reopen",
    operationId: "datasetsRowsReopen",
    summary: "Undo an approval",
    description:
      "Needs the `publish` permission on the Dataset's catalog. Approved rows go back to waiting for approval, out of their Commit; other rows are skipped, and so are rows already written, or being written, to the external target.",
    body: "RowSelectionBody",
  });
  rowAction({
    path: "/api/datasets/{datasetId}/rows/return",
    operationId: "datasetsRowsReturn",
    summary: "Return sent rows for fixing",
    description:
      "Needs the `publish` permission on the Dataset's catalog. The rows can be edited again and carry the note; rows that were not sent, or are approved already, are skipped.",
    body: "ReturnRowsBody",
  });
  rowAction({
    path: "/api/datasets/{datasetId}/selection/send",
    operationId: "datasetsSendSelection",
    summary: "Send the selected rows to approval",
    description:
      "Sends the selected rows whose entity_status is `ready`; the others are skipped. Only the team lead can edit a sent row. `expected_selected` must equal the selection's current size, or the request is a 409 and nothing is sent.",
    body: "SendSelectionBody",
    conflict: "The selection changed since it was counted",
  });

  registry.registerPath({
    method: "patch",
    path: "/api/datasets/{datasetId}/rows/{rowId}/cells/{fieldKey}",
    operationId: "datasetsRowsPatchCell",
    tags: ["datasets"],
    summary: "Patch one work cell",
    description:
      "Requires If-Match with work row_version. Hierarchy enforcement; assigned rows also type-check; unassigned rows use union trees without type check (§9.6). The `target_table_id` column takes a catalog table id (or null): the row moves to that table as a manual assignment would.",
    request: {
      params: datasetParams.extend({
        rowId: z.string(),
        fieldKey: z.string(),
      }),
      headers: ifMatchHeaderSchema,
      body: jsonBody(schemas.PatchCellBody),
    },
    responses: {
      "200": jsonContent(schemas.PatchCellResponse, "Updated cell"),
      ...problems(schemas.ProblemDetails, {
        "401": "Not authenticated",
        "403": "Forbidden",
        "404": "Not found",
        "409": "Conflict",
        "412": "Stale If-Match / row_version",
        "422": "Validation failed",
      }),
    },
  });

  registry.registerPath({
    method: "post",
    path: "/api/datasets/{datasetId}/selection/cells",
    operationId: "datasetsEditSelectionCells",
    tags: ["datasets"],
    summary: "Start writing one value into a column of every selected row",
    description:
      "Starts a `selection_edit` Run that applies the same rules as a single cell edit (hierarchy fill/clear; assigned rows type-check) to every row in the caller's selection, in chunks with progress. Sent rows are skipped. `expected_selected` must equal the selection's current size, or the request is a 409 and nothing is written. On the `target_table_id` column the value is a catalog table id (or null) and every selected row moves to it. The finished Run's `result` has `changed`, `skipped` and `outcome`: `done`, `stale` (the selection changed before the write; nothing written) or `too_many_groups`.",
    request: {
      params: datasetParams,
      body: jsonBody(schemas.SelectionCellsBody),
      headers: idempotencyKeyHeaderSchema,
    },
    responses: {
      "202": jsonContent(schemas.RunResponse, "Run accepted"),
      "200": jsonContent(schemas.RunResponse, "Idempotent replay"),
      ...problems(schemas.ProblemDetails, {
        "401": "Not authenticated",
        "403": "Forbidden",
        "404": "Not found",
        "409":
          "The selection changed since it was counted, a run is active, or the key belongs to another request",
        "422": "Validation failed",
      }),
    },
  });

  registry.registerPath({
    method: "get",
    path: "/api/datasets/{datasetId}/options",
    operationId: "datasetsOptions",
    tags: ["datasets"],
    summary: "List hierarchy options for a field",
    description:
      "Without target_table_id returns the union across catalog tables; parent.* narrows by ancestors.",
    request: {
      params: datasetParams,
      query: datasetOptionsQuerySchema,
    },
    responses: {
      "200": jsonContent(schemas.DatasetOptionsResponse, "Options"),
      ...problems(schemas.ProblemDetails, {
        "401": "Not authenticated",
        "403": "Forbidden",
        "404": "Not found",
        "422": "Validation failed",
      }),
    },
  });
}
