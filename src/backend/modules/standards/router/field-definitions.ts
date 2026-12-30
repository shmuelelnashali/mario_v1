import "server-only";

import { jsonResponse, routeHandler } from "@/core/http/handler";
import { parseJsonBody } from "@/core/http/validate";

import {
  createFieldDefinitionBodySchema,
  patchFieldDefinitionBodySchema,
  rejectFieldDefinitionBodySchema,
} from "../schemas";
import * as service from "../service";

export const standardsRouter = {
  listFieldDefinitions(request: Request): Promise<Response> {
    return routeHandler(request, async () =>
      jsonResponse({ items: await service.listFieldDefinitions(request) }),
    );
  },

  createFieldDefinition(request: Request): Promise<Response> {
    return routeHandler(request, async () => {
      const body = await parseJsonBody(
        request,
        createFieldDefinitionBodySchema,
      );
      return jsonResponse(await service.createFieldDefinition(request, body), {
        status: 201,
      });
    });
  },

  getFieldDefinition(request: Request, fieldId: string): Promise<Response> {
    return routeHandler(request, async () =>
      jsonResponse(await service.getFieldDefinition(request, fieldId)),
    );
  },

  patchFieldDefinition(request: Request, fieldId: string): Promise<Response> {
    return routeHandler(request, async () => {
      const body = await parseJsonBody(request, patchFieldDefinitionBodySchema);
      return jsonResponse(
        await service.patchFieldDefinition(request, fieldId, body),
      );
    });
  },

  resubmitFieldDefinition(
    request: Request,
    fieldId: string,
  ): Promise<Response> {
    return routeHandler(request, async () =>
      jsonResponse(await service.resubmitFieldDefinition(request, fieldId)),
    );
  },

  approveFieldDefinition(request: Request, fieldId: string): Promise<Response> {
    return routeHandler(request, async () =>
      jsonResponse(await service.approveFieldDefinition(request, fieldId)),
    );
  },

  rejectFieldDefinition(request: Request, fieldId: string): Promise<Response> {
    return routeHandler(request, async () => {
      const body = await parseJsonBody(
        request,
        rejectFieldDefinitionBodySchema,
      );
      return jsonResponse(
        await service.rejectFieldDefinition(request, fieldId, body),
      );
    });
  },

  retireFieldDefinition(request: Request, fieldId: string): Promise<Response> {
    return routeHandler(request, async () =>
      jsonResponse(await service.retireFieldDefinition(request, fieldId)),
    );
  },

  getFieldTypes(request: Request): Promise<Response> {
    return routeHandler(request, async () =>
      jsonResponse(await service.getFieldTypesOptions(request)),
    );
  },
};
