import "server-only";

import { jsonResponse, routeHandler } from "@/core/http/handler";
import { parseJsonBody } from "@/core/http/validate";

import {
  createCatalogBodySchema,
  createCatalogTableBodySchema,
  patchCatalogBodySchema,
  patchCatalogTableBodySchema,
} from "./schemas";
import * as service from "./service";

export const catalogsRouter = {
  listCatalogs(request: Request): Promise<Response> {
    return routeHandler(request, async () =>
      jsonResponse({ items: await service.listCatalogs(request) }),
    );
  },

  createCatalog(request: Request): Promise<Response> {
    return routeHandler(request, async () => {
      const body = await parseJsonBody(request, createCatalogBodySchema);
      return jsonResponse(await service.createCatalog(request, body), {
        status: 201,
      });
    });
  },

  getCatalog(request: Request, catalogId: string): Promise<Response> {
    return routeHandler(request, async () =>
      jsonResponse(await service.getCatalog(request, catalogId)),
    );
  },

  patchCatalog(request: Request, catalogId: string): Promise<Response> {
    return routeHandler(request, async () => {
      const body = await parseJsonBody(request, patchCatalogBodySchema);
      return jsonResponse(await service.patchCatalog(request, catalogId, body));
    });
  },

  deleteEmptyCatalog(request: Request, catalogId: string): Promise<Response> {
    return routeHandler(request, async () => {
      await service.deleteEmptyCatalog(request, catalogId);
      return jsonResponse({ ok: true });
    });
  },

  archiveCatalog(request: Request, catalogId: string): Promise<Response> {
    return routeHandler(request, async () => {
      await service.archiveCatalog(request, catalogId);
      return jsonResponse({ ok: true });
    });
  },

  listTables(request: Request, catalogId: string): Promise<Response> {
    return routeHandler(request, async () =>
      jsonResponse({
        items: await service.listCatalogTables(request, catalogId),
      }),
    );
  },

  createTable(request: Request, catalogId: string): Promise<Response> {
    return routeHandler(request, async () => {
      const body = await parseJsonBody(request, createCatalogTableBodySchema);
      return jsonResponse(
        await service.createCatalogTable(request, {
          catalogId,
          body,
          isStructureConfirmed:
            new URL(request.url).searchParams.get(
              "confirm_structure_change",
            ) === "true",
        }),
        {
          status: 201,
        },
      );
    });
  },

  patchTable(
    request: Request,
    catalogId: string,
    tableId: string,
  ): Promise<Response> {
    return routeHandler(request, async () => {
      const body = await parseJsonBody(request, patchCatalogTableBodySchema);
      return jsonResponse(
        await service.patchCatalogTable(request, { catalogId, tableId, body }),
      );
    });
  },

  archiveTable(
    request: Request,
    catalogId: string,
    tableId: string,
  ): Promise<Response> {
    return routeHandler(request, async () => {
      await service.archiveCatalogTable(request, { catalogId, tableId });
      return jsonResponse({ ok: true });
    });
  },
};
