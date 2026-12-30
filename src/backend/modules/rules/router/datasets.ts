import "server-only";

import { jsonResponse, routeHandler } from "@/core/http/handler";
import { parseJsonBody } from "@/core/http/validate";
import { selectionCellsBodySchema } from "@/modules/datasets/public";

import { columnFillBodySchema } from "../schemas";
import { listDatasetColumnMappings } from "../service";
import { startColumnFillRun } from "../service/runs/column-fill";
import { startSelectionEditRun } from "../service/runs/selection-edit";
import {
  getValidationState,
  startValidationRun,
} from "../service/runs/validate";

/** Dataset runs that edit work rows directly, and the work-row validation. */
export const datasetRunHandlers = {
  startColumnFill(request: Request, datasetId: string): Promise<Response> {
    return routeHandler(request, async () => {
      const body = await parseJsonBody(request, columnFillBodySchema);
      const result = await startColumnFillRun(request, { datasetId, body });
      return jsonResponse(result.dto, {
        status: result.created ? 202 : 200,
      });
    });
  },

  startSelectionEdit(request: Request, datasetId: string): Promise<Response> {
    return routeHandler(request, async () => {
      const body = await parseJsonBody(request, selectionCellsBodySchema);
      const result = await startSelectionEditRun(request, { datasetId, body });
      return jsonResponse(result.dto, {
        status: result.created ? 202 : 200,
      });
    });
  },

  workValidationState(request: Request, datasetId: string): Promise<Response> {
    return routeHandler(request, async () =>
      jsonResponse(await getValidationState(request, { datasetId })),
    );
  },

  startWorkValidation(request: Request, datasetId: string): Promise<Response> {
    return routeHandler(request, async () => {
      const result = await startValidationRun(request, { datasetId });
      return jsonResponse(result.dto, {
        status: result.created ? 202 : 200,
      });
    });
  },

  listColumnMappings(request: Request, datasetId: string): Promise<Response> {
    return routeHandler(request, async () =>
      jsonResponse(await listDatasetColumnMappings(request, datasetId)),
    );
  },
};
