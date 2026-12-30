import "server-only";

import { jsonResponse, routeHandler } from "@/core/http/handler";
import { parseJsonBody } from "@/core/http/validate";
import { suggestionRunBodySchema } from "@/modules/runs/public";

import { startRulesRun, type FillOperation } from "../service/runs/start";

export const runHandlers = {
  /** Start a table routing / fill run on a Dataset (async, idempotent). */
  startRun(
    request: Request,
    datasetId: string,
    operation: FillOperation,
  ): Promise<Response> {
    return routeHandler(request, async () => {
      const body = await parseJsonBody(request, suggestionRunBodySchema);
      const result = await startRulesRun(request, {
        datasetId,
        operation,
        body,
      });
      return jsonResponse(result.dto, {
        status: result.created ? 202 : 200,
      });
    });
  },
};
