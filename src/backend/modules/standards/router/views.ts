import "server-only";

import { jsonResponse, routeHandler } from "@/core/http/handler";
import { parseJsonBody } from "@/core/http/validate";

import {
  generateCatalogViewSqlBodySchema,
  saveCatalogViewBodySchema,
} from "../schemas";
import * as service from "../service";

/** Applying a version as a VIEW object in SDE waits for the SDE connection. */
export const catalogViewsRouter = {
  listViews(request: Request, catalogId: string): Promise<Response> {
    return routeHandler(request, async () =>
      jsonResponse({
        items: await service.listCatalogViews(request, { catalogId }),
      }),
    );
  },

  saveView(request: Request, catalogId: string): Promise<Response> {
    return routeHandler(request, async () => {
      const body = await parseJsonBody(request, saveCatalogViewBodySchema);
      return jsonResponse(
        await service.saveCatalogView(request, { catalogId, body }),
        { status: 201 },
      );
    });
  },

  generateSql(request: Request, catalogId: string): Promise<Response> {
    return routeHandler(request, async () => {
      const body = await parseJsonBody(
        request,
        generateCatalogViewSqlBodySchema,
      );
      return jsonResponse(
        await service.generateCatalogViewSql(request, { catalogId, body }),
      );
    });
  },

  listVersions(
    request: Request,
    input: { catalogId: string; viewId: string },
  ): Promise<Response> {
    return routeHandler(request, async () =>
      jsonResponse({
        items: await service.listCatalogViewVersions(request, input),
      }),
    );
  },

  getVersion(
    request: Request,
    input: { catalogId: string; viewId: string; versionId: string },
  ): Promise<Response> {
    return routeHandler(request, async () =>
      jsonResponse(await service.getCatalogViewVersion(request, input)),
    );
  },

  deleteVersion(
    request: Request,
    input: { catalogId: string; viewId: string; versionId: string },
  ): Promise<Response> {
    return routeHandler(request, async () => {
      await service.deleteCatalogViewVersion(request, input);
      return jsonResponse({ ok: true });
    });
  },
};
