import "server-only";

import { jsonResponse, routeHandler } from "@/core/http/handler";
import { requireIdempotencyKey } from "@/core/http/idempotency";
import { parseJsonBody, parseWithSchema } from "@/core/http/validate";

import {
  datasetOptionsQuerySchema,
  duplicateLineEndBodySchema,
  patchCellBodySchema,
  returnRowsBodySchema,
  rowSelectionBodySchema,
  sendSelectionBodySchema,
  setTargetTableBodySchema,
} from "../schemas";
import * as service from "../service";

export const rowActionsRouter = {
  setTargetTable(request: Request, datasetId: string): Promise<Response> {
    return routeHandler(request, async () => {
      const body = await parseJsonBody(request, setTargetTableBodySchema);
      return jsonResponse(
        await service.setTargetTable({ request, datasetId }, body),
      );
    });
  },

  removeRows(request: Request, datasetId: string): Promise<Response> {
    return routeHandler(request, async () => {
      const body = await parseJsonBody(request, rowSelectionBodySchema);
      return jsonResponse(
        await service.removeCopies({ request, datasetId }, body),
      );
    });
  },

  duplicateRows(request: Request, datasetId: string): Promise<Response> {
    return routeHandler(request, async () => {
      const body = await parseJsonBody(request, rowSelectionBodySchema);
      return jsonResponse(
        await service.duplicateRows({
          scope: { request, datasetId },
          body,
        }),
      );
    });
  },

  duplicateLineEnd(request: Request, datasetId: string): Promise<Response> {
    return routeHandler(request, async () => {
      const body = await parseJsonBody(request, duplicateLineEndBodySchema);
      return jsonResponse(
        await service.duplicateRows({
          scope: { request, datasetId },
          body,
          lineEnd: body,
        }),
      );
    });
  },

  patchCell(input: {
    request: Request;
    datasetId: string;
    rowId: string;
    fieldKey: string;
  }): Promise<Response> {
    return routeHandler(input.request, async () => {
      const body = await parseJsonBody(input.request, patchCellBodySchema);
      const result = await service.patchCell({
        scope: {
          request: input.request,
          datasetId: input.datasetId,
        },
        rowId: input.rowId,
        fieldKey: input.fieldKey,
        body,
      });
      return jsonResponse(result, {
        headers: { ETag: `"${result.row_version}"` },
      });
    });
  },

  sendSelection(request: Request, datasetId: string): Promise<Response> {
    return routeHandler(request, async () => {
      const body = await parseJsonBody(request, sendSelectionBodySchema);
      return jsonResponse(
        await service.sendSelection(request, datasetId, body),
      );
    });
  },

  approveRows(request: Request, datasetId: string): Promise<Response> {
    return routeHandler(request, async () => {
      const idempotencyKey = requireIdempotencyKey(request);
      const body = await parseJsonBody(request, rowSelectionBodySchema);
      return jsonResponse(
        await service.approveRows({ request, datasetId, idempotencyKey }, body),
      );
    });
  },

  returnRows(request: Request, datasetId: string): Promise<Response> {
    return routeHandler(request, async () => {
      const body = await parseJsonBody(request, returnRowsBodySchema);
      return jsonResponse(
        await service.returnRows({ request, datasetId }, body),
      );
    });
  },

  sendRows(request: Request, datasetId: string): Promise<Response> {
    return routeHandler(request, async () => {
      const body = await parseJsonBody(request, rowSelectionBodySchema);
      return jsonResponse(await service.sendRows({ request, datasetId }, body));
    });
  },

  withdrawRows(request: Request, datasetId: string): Promise<Response> {
    return routeHandler(request, async () => {
      const body = await parseJsonBody(request, rowSelectionBodySchema);
      return jsonResponse(
        await service.withdrawRows({ request, datasetId }, body),
      );
    });
  },

  reopenRows(request: Request, datasetId: string): Promise<Response> {
    return routeHandler(request, async () => {
      const body = await parseJsonBody(request, rowSelectionBodySchema);
      return jsonResponse(
        await service.reopenRows({ request, datasetId }, body),
      );
    });
  },

  options(request: Request, datasetId: string): Promise<Response> {
    return routeHandler(request, async () => {
      const url = new URL(request.url);
      const query = parseWithSchema(
        datasetOptionsQuerySchema,
        Object.fromEntries(url.searchParams),
      );
      const parents: Record<string, string> = {};
      for (const [key, value] of url.searchParams.entries()) {
        if (key.startsWith("parent.")) {
          parents[key.slice("parent.".length)] = value;
        }
      }
      return jsonResponse(
        await service.listFieldOptions({
          scope: { request, datasetId },
          fieldKey: query.field_key,
          targetTableId: query.target_table_id ?? null,
          parents,
        }),
      );
    });
  },
};
