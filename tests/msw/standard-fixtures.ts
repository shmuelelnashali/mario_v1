import { http, HttpResponse } from "msw";

import type {
  FieldTypesOptions,
  TableField,
  TableFieldNode,
  TableFieldValue,
} from "../../src/frontend/shared/api/generated";

const TS = "2026-01-01T00:00:00.000Z";

export function makeTableField(
  overrides: Partial<TableField> & Pick<TableField, "id">,
): TableField {
  return {
    catalog_id: "CAT-TEST-1",
    catalog_table_id: "CTB-TEST-1",
    field_definition_id: "FLD-TEST-1",
    data_type: "text",
    type_params: {},
    physical_name: "road_name",
    fill_mode: "manual",
    is_id: false,
    sort_order: 0,
    parent_field_id: null,
    depth: 0,
    row_version: 1,
    created_at: TS,
    updated_at: TS,
    ...overrides,
  };
}

export function makeValue(
  overrides: Partial<TableFieldValue> & Pick<TableFieldValue, "id" | "code">,
): TableFieldValue {
  return {
    table_field_id: "TFD-1",
    label_he: overrides.code,
    status: "active",
    row_version: 1,
    created_at: TS,
    updated_at: TS,
    ...overrides,
  };
}

export function makeNode(
  overrides: Partial<TableFieldNode> &
    Pick<TableFieldNode, "id" | "value_id" | "table_field_id">,
): TableFieldNode {
  return {
    parent_field_id: null,
    parent_node_id: null,
    sort_order: 0,
    row_version: 1,
    created_at: TS,
    updated_at: TS,
    ...overrides,
  };
}

const DATA_TYPES = [
  "text",
  "short",
  "long",
  "double",
  "date",
  "guid",
  "bool",
  "wkt",
] as const;

/** Catalog as the server builds it (JSON Schema per type, full cast matrix). */
export function makeFieldTypesOptions(): FieldTypesOptions {
  const castMatrix = Object.fromEntries(
    DATA_TYPES.map((from) => [
      from,
      Object.fromEntries(
        DATA_TYPES.map((to) => [
          to,
          from === to || to === "text" ? "always" : "never",
        ]),
      ),
    ]),
  ) as FieldTypesOptions["cast_matrix"];
  const targetStorage = { type: "object", additionalProperties: {} };
  return {
    data_types: [...DATA_TYPES],
    type_params: {
      text: ["max_length?", "target_storage?"],
      short: ["min?", "max?", "target_storage?"],
      long: ["min?", "max?", "target_storage?"],
      double: ["precision?", "scale?", "target_storage?"],
      date: ["with_time", "target_storage?"],
      guid: ["target_storage?"],
      bool: ["target_storage?"],
      wkt: ["geometry_type", "srid?", "target_storage?"],
    },
    type_params_schema: {
      text: {
        type: "object",
        properties: {
          max_length: { type: "integer", exclusiveMinimum: 0 },
          target_storage: targetStorage,
        },
      },
      short: {
        type: "object",
        properties: {
          min: { type: "integer" },
          max: { type: "integer" },
          target_storage: targetStorage,
        },
      },
      long: {
        type: "object",
        properties: {
          min: { type: "integer" },
          max: { type: "integer" },
          target_storage: targetStorage,
        },
      },
      double: {
        type: "object",
        properties: {
          precision: { type: "integer", exclusiveMinimum: 0 },
          scale: { type: "integer", minimum: 0 },
          target_storage: targetStorage,
        },
      },
      date: {
        type: "object",
        properties: {
          with_time: { type: "boolean", default: false },
          target_storage: targetStorage,
        },
      },
      guid: { type: "object", properties: { target_storage: targetStorage } },
      bool: { type: "object", properties: { target_storage: targetStorage } },
      wkt: {
        type: "object",
        properties: {
          geometry_type: {
            type: "string",
            enum: [
              "point",
              "line",
              "polygon",
              "multipoint",
              "multiline",
              "multipolygon",
              "any",
            ],
            default: "any",
          },
          srid: { type: "integer" },
          target_storage: targetStorage,
        },
      },
    },
    cast_matrix: castMatrix,
  };
}

export type StandardEditorState = {
  fields: TableField[];
  values: TableFieldValue[];
  nodes: TableFieldNode[];
};

export function makeEditorState(
  overrides: Partial<StandardEditorState> = {},
): StandardEditorState {
  // Clone so handlers that mutate the state never leak into shared fixtures.
  return structuredClone({
    fields: [],
    values: [],
    nodes: [],
    ...overrides,
  });
}

const BASE = "/api/catalogs/:catalogId";

function staleResponse() {
  return HttpResponse.json(
    { title: "Precondition Failed", status: 412, detail: "stale" },
    { status: 412 },
  );
}

type Row = { id: string; row_version: number };

/** PATCH/DELETE guard: 404 for an unknown id, 412 when `If-Match` is behind. */
function guardRow<T extends Row>(
  rows: T[],
  id: string,
  ifMatch: string | null,
): { row: T } | { response: Response } {
  const row = rows.find((item) => item.id === id);
  if (!row) {
    return {
      response: HttpResponse.json(
        { title: "Not Found", status: 404 },
        { status: 404 },
      ),
    };
  }
  return String(row.row_version) === ifMatch
    ? { row }
    : { response: staleResponse() };
}

/** In-memory standard editor API for UI tests; mutate `state` to script scenarios. */
export function standardEditorHandlers(state: StandardEditorState) {
  let seq = 100;
  const nextId = (prefix: string) => `${prefix}-NEW-${(seq += 1)}`;
  return [
    http.get("/api/field-types", () =>
      HttpResponse.json(makeFieldTypesOptions()),
    ),
    http.get(`${BASE}/fields`, ({ request }) => {
      const tableId = new URL(request.url).searchParams.get("catalog_table_id");
      return HttpResponse.json({
        items: state.fields.filter(
          (field) => !tableId || field.catalog_table_id === tableId,
        ),
      });
    }),
    http.post(`${BASE}/fields`, async ({ request }) => {
      const body = (await request.json()) as Partial<TableField>;
      const created = makeTableField({
        ...body,
        id: nextId("TFD"),
        physical_name: body.physical_name ?? "new_field",
      });
      state.fields.push(created);
      return HttpResponse.json(created, { status: 201 });
    }),
    http.patch(`${BASE}/fields/:fieldId`, async ({ request, params }) => {
      const guard = guardRow(
        state.fields,
        String(params.fieldId),
        request.headers.get("If-Match"),
      );
      if ("response" in guard) return guard.response;
      Object.assign(guard.row, await request.json(), {
        row_version: guard.row.row_version + 1,
      });
      return HttpResponse.json(guard.row);
    }),
    http.delete(`${BASE}/fields/:fieldId`, ({ request, params }) => {
      const guard = guardRow(
        state.fields,
        String(params.fieldId),
        request.headers.get("If-Match"),
      );
      if ("response" in guard) return guard.response;
      state.fields = state.fields.filter((f) => f.id !== guard.row.id);
      return HttpResponse.json({ ok: true });
    }),
    http.get(`${BASE}/fields/:fieldId/values`, ({ params }) =>
      HttpResponse.json({
        items: state.values.filter((v) => v.table_field_id === params.fieldId),
      }),
    ),
    http.post(`${BASE}/fields/:fieldId/values`, async ({ request, params }) => {
      const body = (await request.json()) as {
        code: string;
        label_he: string;
      };
      if (
        state.values.some(
          (v) => v.table_field_id === params.fieldId && v.code === body.code,
        )
      ) {
        return HttpResponse.json(
          {
            title: "Conflict",
            status: 409,
            detail: "Value code already exists on this field",
            errors: [{ path: "code", message: "Already exists" }],
          },
          { status: 409 },
        );
      }
      const created = makeValue({
        ...body,
        id: nextId("TFV"),
        table_field_id: String(params.fieldId),
      });
      state.values.push(created);
      return HttpResponse.json(created, { status: 201 });
    }),
    http.patch(
      `${BASE}/fields/:fieldId/values/:valueId`,
      async ({ request, params }) => {
        const guard = guardRow(
          state.values,
          String(params.valueId),
          request.headers.get("If-Match"),
        );
        if ("response" in guard) return guard.response;
        Object.assign(guard.row, await request.json(), {
          row_version: guard.row.row_version + 1,
        });
        return HttpResponse.json(guard.row);
      },
    ),
    http.delete(
      `${BASE}/fields/:fieldId/values/:valueId`,
      ({ request, params }) => {
        const guard = guardRow(
          state.values,
          String(params.valueId),
          request.headers.get("If-Match"),
        );
        if ("response" in guard) return guard.response;
        state.values = state.values.filter((v) => v.id !== guard.row.id);
        return HttpResponse.json({ ok: true });
      },
    ),
    http.get(`${BASE}/fields/:fieldId/nodes`, ({ params }) =>
      HttpResponse.json({
        items: state.nodes.filter((n) => n.table_field_id === params.fieldId),
      }),
    ),
    http.post(`${BASE}/fields/:fieldId/nodes`, async ({ request, params }) => {
      const body = (await request.json()) as Partial<TableFieldNode> & {
        value_id: string;
      };
      const created = makeNode({
        ...body,
        id: nextId("TFN"),
        table_field_id: String(params.fieldId),
      });
      state.nodes.push(created);
      return HttpResponse.json(created, { status: 201 });
    }),
    http.patch(
      `${BASE}/fields/:fieldId/nodes/:nodeId`,
      async ({ request, params }) => {
        const guard = guardRow(
          state.nodes,
          String(params.nodeId),
          request.headers.get("If-Match"),
        );
        if ("response" in guard) return guard.response;
        Object.assign(guard.row, await request.json(), {
          row_version: guard.row.row_version + 1,
        });
        return HttpResponse.json(guard.row);
      },
    ),
    http.delete(
      `${BASE}/fields/:fieldId/nodes/:nodeId`,
      ({ request, params }) => {
        const guard = guardRow(
          state.nodes,
          String(params.nodeId),
          request.headers.get("If-Match"),
        );
        if ("response" in guard) return guard.response;
        state.nodes = state.nodes.filter((n) => n.id !== guard.row.id);
        return HttpResponse.json({ ok: true });
      },
    ),
  ];
}
