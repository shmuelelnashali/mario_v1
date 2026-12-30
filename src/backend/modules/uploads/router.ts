import "server-only";

import { jsonResponse, routeHandler } from "@/core/http/handler";
import { parseJsonBody } from "@/core/http/validate";

import {
  associationBodySchema,
  createUploadBatchBodySchema,
  fileServiceMetadataBodySchema,
  fileServiceUploadBodySchema,
} from "./schemas";
import * as service from "./service";

export const ingestionRouter = {
  listUploads(request: Request): Promise<Response> {
    return routeHandler(request, async () =>
      jsonResponse(await service.listUploads(request)),
    );
  },

  createUpload(request: Request): Promise<Response> {
    return routeHandler(request, async () =>
      jsonResponse(await service.createUpload(request), { status: 201 }),
    );
  },

  createUploadBatch(request: Request): Promise<Response> {
    return routeHandler(request, async () => {
      const body = await parseJsonBody(request, createUploadBatchBodySchema);
      return jsonResponse(await service.createUploadBatch(request, body), {
        status: 201,
      });
    });
  },

  listUploadBatches(request: Request): Promise<Response> {
    return routeHandler(request, async () =>
      jsonResponse(await service.listUploadBatches(request)),
    );
  },

  getUploadBatch(request: Request, batchId: string): Promise<Response> {
    return routeHandler(request, async () =>
      jsonResponse(await service.getUploadBatch(request, batchId)),
    );
  },

  deleteUploadBatch(request: Request, batchId: string): Promise<Response> {
    return routeHandler(request, async () =>
      jsonResponse(await service.deleteUploadBatch(request, batchId)),
    );
  },

  getUpload(request: Request, uploadId: string): Promise<Response> {
    return routeHandler(request, async () =>
      jsonResponse(await service.getUpload(request, uploadId)),
    );
  },

  discardUpload(request: Request, uploadId: string): Promise<Response> {
    return routeHandler(request, async () =>
      jsonResponse(await service.discardUpload(request, uploadId)),
    );
  },

  deleteDataset(request: Request, datasetId: string): Promise<Response> {
    return routeHandler(request, async () =>
      jsonResponse(await service.deleteDataset(request, datasetId)),
    );
  },

  inspect(request: Request, uploadId: string): Promise<Response> {
    return routeHandler(request, async () =>
      jsonResponse(await service.inspectUpload(request, uploadId)),
    );
  },

  association(request: Request, uploadId: string): Promise<Response> {
    return routeHandler(request, async () => {
      const body = await parseJsonBody(request, associationBodySchema);
      return jsonResponse(
        await service.associateUpload(request, uploadId, body),
      );
    });
  },

  listFileServiceSources(request: Request): Promise<Response> {
    return routeHandler(request, async () =>
      jsonResponse(await service.listFileServiceSources(request)),
    );
  },

  fetchFileServiceMetadata(
    request: Request,
    sourceId: string,
  ): Promise<Response> {
    return routeHandler(request, async () => {
      const body = await parseJsonBody(request, fileServiceMetadataBodySchema);
      return jsonResponse(
        await service.fetchFileServiceMetadata(request, sourceId, body),
      );
    });
  },

  createFileServiceUploads(
    request: Request,
    sourceId: string,
  ): Promise<Response> {
    return routeHandler(request, async () => {
      const body = await parseJsonBody(request, fileServiceUploadBodySchema);
      return jsonResponse(
        await service.createFileServiceUploads(request, sourceId, body),
        { status: 201 },
      );
    });
  },

  import(request: Request, uploadId: string): Promise<Response> {
    return routeHandler(request, async () =>
      jsonResponse(await service.startImport(request, uploadId), {
        status: 202,
      }),
    );
  },
};
