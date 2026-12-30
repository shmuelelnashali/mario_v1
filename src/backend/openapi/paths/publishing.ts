import type { OpenAPIRegistry } from "@asteasolutions/zod-to-openapi";
import { z } from "zod";

import {
  idempotencyKeyHeaderSchema,
  jsonBody,
  jsonContent,
  problems,
} from "../helpers";
import type { RegisteredSchemas } from "../register-components";

export function registerPublishingPaths(
  registry: OpenAPIRegistry,
  schemas: RegisteredSchemas,
): void {
  const commitParams = z.object({ commitId: z.string() });
  const readErrors = {
    "401": "Not authenticated",
    "403": "Forbidden",
    "404": "Not found",
  };

  registry.registerPath({
    method: "get",
    path: "/api/datasets/{datasetId}/commits",
    operationId: "listDatasetCommits",
    tags: ["publishing"],
    summary: "List a Dataset's commits",
    description:
      "The latest 50 Commits, newest first. Each is the rows of one approval on their way to the external target; `run_id` is the run that streams its progress.",
    request: { params: z.object({ datasetId: z.string() }) },
    responses: {
      "200": jsonContent(schemas.CommitListResponse, "Commits"),
      ...problems(schemas.ProblemDetails, readErrors),
    },
  });

  registry.registerPath({
    method: "get",
    path: "/api/commits/{commitId}",
    operationId: "getCommit",
    tags: ["publishing"],
    summary: "Get a commit",
    description:
      "A Commit with the rows the target refused and why. The rest of its rows are published even when the Commit failed because of them.",
    request: { params: commitParams },
    responses: {
      "200": jsonContent(schemas.CommitDetail, "Commit"),
      ...problems(schemas.ProblemDetails, readErrors),
    },
  });

  registry.registerPath({
    method: "post",
    path: "/api/commits/{commitId}/retry",
    operationId: "retryCommit",
    tags: ["publishing"],
    summary: "Publish a commit again",
    description:
      "Needs the `publish` permission. Puts a failed or cancelled Commit back in line, on a new run; rows already published are not written again.",
    request: {
      params: commitParams,
      headers: idempotencyKeyHeaderSchema,
      body: jsonBody(schemas.RetryCommitBody),
    },
    responses: {
      "200": jsonContent(schemas.CommitDetail, "Commit"),
      ...problems(schemas.ProblemDetails, {
        ...readErrors,
        "409": "The commit is not failed or cancelled, or the key was used",
        "422": "Validation failed",
      }),
    },
  });
}
