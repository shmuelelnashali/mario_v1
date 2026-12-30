import "server-only";

import { jsonResponse, routeHandler } from "@/core/http/handler";
import { requireIdempotencyKey } from "@/core/http/idempotency";
import { parseJsonBody } from "@/core/http/validate";

import { retryCommitBodySchema } from "./schemas";
import * as service from "./service";

export const publishingRouter = {
  list(request: Request, datasetId: string): Promise<Response> {
    return routeHandler(request, async () =>
      jsonResponse(await service.listCommits(request, datasetId)),
    );
  },

  get(request: Request, commitId: string): Promise<Response> {
    return routeHandler(request, async () =>
      jsonResponse(await service.getCommit(request, commitId)),
    );
  },

  retry(request: Request, commitId: string): Promise<Response> {
    return routeHandler(request, async () => {
      const idempotencyKey = requireIdempotencyKey(request);
      const body = await parseJsonBody(request, retryCommitBodySchema);
      return jsonResponse(
        await service.retryCommit({ request, commitId, idempotencyKey }, body),
      );
    });
  },
};
