import "server-only";

import { jsonResponse, routeHandler } from "@/core/http/handler";
import { parseJsonBody } from "@/core/http/validate";

import {
  locateRowBodySchema,
  rowsQueryBodySchema,
  selectionRoundBodySchema,
  selectionRowBodySchema,
  selectionSummaryBodySchema,
} from "../schemas";
import * as service from "../service";

export const datasetViewRouter = {
  queryRawRows(request: Request, datasetId: string): Promise<Response> {
    return routeHandler(request, async () => {
      const body = await parseJsonBody(request, rowsQueryBodySchema);
      return jsonResponse(
        await service.queryDatasetRawRows(request, datasetId, body),
      );
    });
  },

  queryEnrichmentRows(request: Request, datasetId: string): Promise<Response> {
    return routeHandler(request, async () => {
      const body = await parseJsonBody(request, rowsQueryBodySchema);
      return jsonResponse(
        await service.queryDatasetEnrichmentRows(request, datasetId, body),
      );
    });
  },

  locateRow(request: Request, datasetId: string): Promise<Response> {
    return routeHandler(request, async () => {
      const body = await parseJsonBody(request, locateRowBodySchema);
      return jsonResponse(
        await service.locateDatasetRow(request, datasetId, body),
      );
    });
  },

  addSelectionRound(request: Request, datasetId: string): Promise<Response> {
    return routeHandler(request, async () => {
      const body = await parseJsonBody(request, selectionRoundBodySchema);
      return jsonResponse(
        await service.addSelectionRound(request, datasetId, body),
      );
    });
  },

  toggleSelectionRow(request: Request, datasetId: string): Promise<Response> {
    return routeHandler(request, async () => {
      const body = await parseJsonBody(request, selectionRowBodySchema);
      return jsonResponse(
        await service.toggleSelectionRow(request, datasetId, body),
      );
    });
  },

  getSelection(request: Request, datasetId: string): Promise<Response> {
    return routeHandler(request, async () =>
      jsonResponse(await service.getDatasetSelectionState(request, datasetId)),
    );
  },

  clearSelection(request: Request, datasetId: string): Promise<Response> {
    return routeHandler(request, async () =>
      jsonResponse(await service.clearDatasetSelection(request, datasetId)),
    );
  },

  summarizeSelection(request: Request, datasetId: string): Promise<Response> {
    return routeHandler(request, async () => {
      const body = await parseJsonBody(request, selectionSummaryBodySchema);
      return jsonResponse(
        await service.summarizeDatasetSelection(request, datasetId, body),
      );
    });
  },
};
