import type { OpenAPIRegistry } from "@asteasolutions/zod-to-openapi";
import { z } from "zod";

import {
  idempotencyKeyHeaderSchema,
  jsonBody,
  jsonContent,
  problems,
} from "../helpers";
import type { RegisteredSchemas } from "../register-components";

export function registerIngestionPaths(
  registry: OpenAPIRegistry,
  schemas: RegisteredSchemas,
): void {
  const uploadParams = z.object({ uploadId: z.string() });
  const errors = problems(schemas.ProblemDetails, {
    "401": "Not authenticated",
    "403": "Forbidden",
    "404": "Not found",
    "409": "Conflict",
    "422": "Validation failed",
  });
  const base = "/api/ingestion/uploads";

  registry.registerPath({
    method: "get",
    path: base,
    operationId: "listIngestionUploads",
    tags: ["ingestion"],
    summary: "List uploads",
    description: "The caller's uploads; a Super Admin sees all of them.",
    responses: {
      "200": jsonContent(schemas.IngestionUploadListResponse, "Uploads"),
      ...errors,
    },
  });
  registry.registerPath({
    method: "post",
    path: base,
    operationId: "createIngestionUpload",
    tags: ["ingestion"],
    summary: "Upload a file",
    description: "Streams one file to server storage.",
    request: {
      query: z.object({
        batch_id: z.string().min(1),
      }),
      body: {
        required: true,
        content: {
          "multipart/form-data": {
            schema: z.object({
              file: z.string().openapi({ format: "binary" }),
            }),
          },
        },
      },
    },
    responses: {
      "201": jsonContent(schemas.IngestionUploadResponse, "Upload"),
      ...errors,
    },
  });
  registry.registerPath({
    method: "get",
    path: `${base}/{uploadId}`,
    operationId: "getIngestionUpload",
    tags: ["ingestion"],
    summary: "Get an upload",
    description: "Upload state, layers and latest run, for resuming.",
    request: { params: uploadParams },
    responses: {
      "200": jsonContent(schemas.IngestionUploadResponse, "Upload"),
      ...errors,
    },
  });
  registry.registerPath({
    method: "delete",
    path: `${base}/{uploadId}`,
    operationId: "deleteIngestionUpload",
    tags: ["ingestion"],
    summary: "Discard an upload",
    description: "Removes an upload that has not been imported.",
    request: { params: uploadParams },
    responses: {
      "200": jsonContent(schemas.OkResponse, "Discarded"),
      ...errors,
    },
  });
  registry.registerPath({
    method: "post",
    path: `${base}/{uploadId}/inspect`,
    operationId: "inspectIngestionUpload",
    tags: ["ingestion"],
    summary: "Detect format and layers",
    description: "Reads the file and records its layers.",
    request: { params: uploadParams },
    responses: {
      "200": jsonContent(schemas.IngestionInspectResponse, "Inspection"),
      ...errors,
    },
  });
  registry.registerPath({
    method: "put",
    path: `${base}/{uploadId}/association`,
    operationId: "associateIngestionUpload",
    tags: ["ingestion"],
    summary: "Associate an upload with a catalog",
    description: "Creates the Dataset the import will fill.",
    request: {
      params: uploadParams,
      body: jsonBody(schemas.IngestionAssociationBody),
    },
    responses: {
      "200": jsonContent(schemas.IngestionUploadResponse, "Upload"),
      ...errors,
    },
  });
  const fileServiceParams = z.object({ sourceId: z.string() });
  const fileServiceErrors = {
    ...errors,
    ...problems(schemas.ProblemDetails, {
      "503": "File service unreachable or rejected the credentials",
    }),
  };
  registry.registerPath({
    method: "get",
    path: "/api/ingestion/file-services",
    operationId: "listFileServiceSources",
    tags: ["ingestion"],
    summary: "List the configured file services",
    description:
      "The file services uploads can be pulled from, with the search fields each source allows.",
    responses: {
      "200": jsonContent(schemas.FileServiceSourcesResponse, "Sources"),
      ...errors,
    },
  });
  registry.registerPath({
    method: "post",
    path: "/api/ingestion/file-services/{sourceId}/metadata",
    operationId: "fetchFileServiceMetadata",
    tags: ["ingestion"],
    summary: "Files and layers of a file service",
    description:
      "Metadata of the files matching the filters, grouped by item. Each layer has its feature count and a group id shared by layers with the same field keys.",
    request: {
      params: fileServiceParams,
      body: jsonBody(schemas.FileServiceMetadataBody),
    },
    responses: {
      "200": jsonContent(schemas.FileServiceMetadataResponse, "Metadata"),
      ...fileServiceErrors,
    },
  });
  registry.registerPath({
    method: "post",
    path: "/api/ingestion/file-services/{sourceId}/uploads",
    operationId: "createFileServiceUploads",
    tags: ["ingestion"],
    summary: "Upload layers from a file service",
    description:
      "Creates one upload per selected layer, or per group of layers when unite_layers is set, and downloads their features in the background. While status is downloading, inspect_loaded / inspect_total count rows.",
    request: {
      params: fileServiceParams,
      body: jsonBody(schemas.FileServiceUploadBody),
    },
    responses: {
      "201": jsonContent(schemas.FileServiceUploadsResponse, "Uploads"),
      ...fileServiceErrors,
    },
  });
  registry.registerPath({
    method: "post",
    path: "/api/ingestion/upload-batches",
    operationId: "createIngestionUploadBatch",
    tags: ["ingestion"],
    summary: "Create an upload batch",
    description:
      "Opens a batch that groups every file from the same wizard action.",
    request: {
      body: jsonBody(schemas.IngestionCreateUploadBatchBody),
    },
    responses: {
      "201": jsonContent(schemas.IngestionUploadBatchResponse, "Upload batch"),
      ...errors,
    },
  });
  registry.registerPath({
    method: "get",
    path: "/api/ingestion/upload-batches",
    operationId: "listIngestionUploadBatches",
    tags: ["ingestion"],
    summary: "List upload batches",
    description:
      "Complete uploads visible to the caller. Defaults to the caller's own batches.",
    request: {
      query: z.object({
        scope: z.enum(["mine", "all"]).optional(),
        uploaded_by: z.string().optional(),
        uploader: z.string().optional(),
        catalog_id: z.string().optional(),
        from: z.string().datetime().optional(),
        to: z.string().datetime().optional(),
        page: z.coerce.number().int().min(1).optional(),
        page_size: z
          .union([z.literal(5), z.literal(10), z.literal(20), z.literal(50)])
          .optional(),
      }),
    },
    responses: {
      "200": jsonContent(
        schemas.IngestionUploadBatchListResponse,
        "Upload batches",
      ),
      ...errors,
    },
  });
  registry.registerPath({
    method: "get",
    path: "/api/ingestion/upload-batches/{batchId}",
    operationId: "getIngestionUploadBatch",
    tags: ["ingestion"],
    summary: "Get an upload batch",
    description:
      "Files in the batch and approval counts from Dataset work tables.",
    request: {
      params: z.object({ batchId: z.string() }),
    },
    responses: {
      "200": jsonContent(schemas.IngestionUploadBatchDetail, "Upload batch"),
      ...errors,
    },
  });
  registry.registerPath({
    method: "delete",
    path: "/api/ingestion/upload-batches/{batchId}",
    operationId: "deleteIngestionUploadBatch",
    tags: ["ingestion"],
    summary: "Delete an upload batch",
    description:
      "Deletes every file and Dataset in the batch. The owner or a user with upload permission on the catalog may delete it.",
    request: {
      params: z.object({ batchId: z.string() }),
    },
    responses: {
      "200": jsonContent(schemas.OkResponse, "Deleted"),
      ...errors,
    },
  });
  registry.registerPath({
    method: "post",
    path: `${base}/{uploadId}/import`,
    operationId: "importIngestionUpload",
    tags: ["ingestion"],
    summary: "Start the import run",
    description: "Loads the upload into the Dataset's tables.",
    request: { params: uploadParams, headers: idempotencyKeyHeaderSchema },
    responses: {
      "202": jsonContent(schemas.IngestionImportResponse, "Run accepted"),
      ...errors,
    },
  });
}
