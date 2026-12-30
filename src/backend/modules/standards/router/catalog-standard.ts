import "server-only";

import { ValidationError } from "@/core/errors";
import { jsonResponse, routeHandler } from "@/core/http/handler";
import { parseJsonBody } from "@/core/http/validate";

import {
  createTableFieldBodySchema,
  createTableFieldNodeBodySchema,
  createTableFieldValueBodySchema,
  hierarchyOptionsQuerySchema,
  patchTableFieldBodySchema,
  patchTableFieldNodeBodySchema,
  patchTableFieldValueBodySchema,
} from "../schemas";
import * as service from "../service";
import { catalogViewsRouter } from "./views";

function isStructureConfirmed(request: Request): boolean {
  return (
    new URL(request.url).searchParams.get("confirm_structure_change") === "true"
  );
}

function parseParentsQuery(
  parentsRaw: string | null,
): Record<string, string> | undefined {
  if (!parentsRaw) return undefined;
  try {
    const parsed: unknown = JSON.parse(parentsRaw);
    if (
      typeof parsed !== "object" ||
      parsed === null ||
      Array.isArray(parsed)
    ) {
      throw new ValidationError("parents must be a JSON object", [
        { path: "parents", message: "Expected object of field_key → code" },
      ]);
    }
    const parents: Record<string, string> = {};
    for (const [key, value] of Object.entries(parsed)) {
      if (typeof value !== "string") {
        throw new ValidationError("parents values must be strings", [
          { path: `parents.${key}`, message: "Expected string code" },
        ]);
      }
      parents[key] = value;
    }
    return parents;
  } catch (error) {
    if (error instanceof ValidationError) throw error;
    throw new ValidationError("parents is not valid JSON", [
      { path: "parents", message: "Invalid JSON" },
    ]);
  }
}
export const catalogStandardRouter = {
  listFields(request: Request, catalogId: string): Promise<Response> {
    return routeHandler(request, async () => {
      const url = new URL(request.url);
      const catalogTableId =
        url.searchParams.get("catalog_table_id") ?? undefined;
      return jsonResponse({
        items: await service.listTableFields(request, {
          catalogId,
          catalogTableId,
        }),
      });
    });
  },

  createField(request: Request, catalogId: string): Promise<Response> {
    return routeHandler(request, async () => {
      const body = await parseJsonBody(request, createTableFieldBodySchema);
      return jsonResponse(
        await service.createTableField(request, {
          catalogId,
          confirmStructureChange: isStructureConfirmed(request),
          body,
        }),
        { status: 201 },
      );
    });
  },

  patchField(
    request: Request,
    input: { catalogId: string; fieldId: string },
  ): Promise<Response> {
    return routeHandler(request, async () => {
      const body = await parseJsonBody(request, patchTableFieldBodySchema);
      return jsonResponse(
        await service.patchTableField(request, {
          ...input,
          confirmStructureChange: isStructureConfirmed(request),
          body,
        }),
      );
    });
  },

  deleteField(
    request: Request,
    input: { catalogId: string; fieldId: string },
  ): Promise<Response> {
    return routeHandler(request, async () => {
      await service.deleteTableField(request, {
        ...input,
        confirmStructureChange: isStructureConfirmed(request),
      });
      return jsonResponse({ ok: true });
    });
  },

  listValues(
    request: Request,
    input: { catalogId: string; fieldId: string },
  ): Promise<Response> {
    return routeHandler(request, async () =>
      jsonResponse({
        items: await service.listTableFieldValues(request, input),
      }),
    );
  },

  createValue(
    request: Request,
    input: { catalogId: string; fieldId: string },
  ): Promise<Response> {
    return routeHandler(request, async () => {
      const body = await parseJsonBody(
        request,
        createTableFieldValueBodySchema,
      );
      return jsonResponse(
        await service.createTableFieldValue(request, { ...input, body }),
        { status: 201 },
      );
    });
  },

  patchValue(
    request: Request,
    input: {
      catalogId: string;
      fieldId: string;
      valueId: string;
    },
  ): Promise<Response> {
    return routeHandler(request, async () => {
      const body = await parseJsonBody(request, patchTableFieldValueBodySchema);
      return jsonResponse(
        await service.patchTableFieldValue(request, { ...input, body }),
      );
    });
  },

  deleteValue(
    request: Request,
    input: {
      catalogId: string;
      fieldId: string;
      valueId: string;
    },
  ): Promise<Response> {
    return routeHandler(request, async () => {
      await service.deleteTableFieldValue(request, input);
      return jsonResponse({ ok: true });
    });
  },

  listNodes(
    request: Request,
    input: { catalogId: string; fieldId: string },
  ): Promise<Response> {
    return routeHandler(request, async () =>
      jsonResponse({
        items: await service.listTableFieldNodes(request, input),
      }),
    );
  },

  createNode(
    request: Request,
    input: { catalogId: string; fieldId: string },
  ): Promise<Response> {
    return routeHandler(request, async () => {
      const body = await parseJsonBody(request, createTableFieldNodeBodySchema);
      return jsonResponse(
        await service.createTableFieldNode(request, { ...input, body }),
        { status: 201 },
      );
    });
  },

  patchNode(
    request: Request,
    input: {
      catalogId: string;
      fieldId: string;
      nodeId: string;
    },
  ): Promise<Response> {
    return routeHandler(request, async () => {
      const body = await parseJsonBody(request, patchTableFieldNodeBodySchema);
      return jsonResponse(
        await service.patchTableFieldNode(request, { ...input, body }),
      );
    });
  },

  deleteNode(
    request: Request,
    input: {
      catalogId: string;
      fieldId: string;
      nodeId: string;
    },
  ): Promise<Response> {
    return routeHandler(request, async () => {
      await service.deleteTableFieldNode(request, input);
      return jsonResponse({ ok: true });
    });
  },

  ...catalogViewsRouter,

  getOptions(request: Request, catalogId: string): Promise<Response> {
    return routeHandler(request, async () => {
      const url = new URL(request.url);
      const query = hierarchyOptionsQuerySchema.parse({
        field_key: url.searchParams.get("field_key") ?? "",
        catalog_table_id: url.searchParams.get("catalog_table_id") ?? undefined,
        parents: parseParentsQuery(url.searchParams.get("parents")),
      });
      return jsonResponse({
        items: await service.getHierarchyOptions(request, {
          catalogId,
          query,
        }),
      });
    });
  },
};
