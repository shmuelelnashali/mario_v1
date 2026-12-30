import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";

import {
  createFieldNode,
  createFieldValue,
  deleteFieldValue,
  fetchFieldValues,
} from "./hierarchy-api";
import { fetchFieldTypes } from "./field-types-api";
import { StandardApiError } from "./standard-api-error";
import {
  createTableField,
  deleteTableField,
  fetchTableFields,
  patchTableField,
} from "./table-fields-api";
import {
  makeEditorState,
  makeNode,
  makeTableField,
  makeValue,
  standardEditorHandlers,
} from "../../../../../tests/msw/standard-fixtures";
import { server } from "../../../../../tests/msw/server";

const scope = { catalogId: "CAT-TEST-1" };

describe("field types API", () => {
  it("loads the field-type catalog with a JSON Schema per type", async () => {
    server.use(...standardEditorHandlers(makeEditorState()));
    const fieldTypes = await fetchFieldTypes();
    expect(fieldTypes.data_types).toContain("wkt");
    expect(fieldTypes.type_params_schema.text).toMatchObject({
      type: "object",
    });
  });

  it("maps a Problem Details failure onto StandardApiError", async () => {
    server.use(
      http.get("/api/catalogs/:catalogId/fields", () =>
        HttpResponse.json(
          { title: "Forbidden", status: 403, detail: "no", trace_id: "t-9" },
          { status: 403 },
        ),
      ),
    );
    const failure = await fetchTableFields(scope).catch(
      (error: unknown) => error,
    );
    expect(failure).toBeInstanceOf(StandardApiError);
    expect(failure).toMatchObject({ status: 403, traceId: "t-9" });
  });
});

describe("table fields API", () => {
  it("lists, creates, patches and deletes with If-Match", async () => {
    const state = makeEditorState({
      fields: [makeTableField({ id: "TFD-1", row_version: 3 })],
    });
    server.use(...standardEditorHandlers(state));

    expect((await fetchTableFields(scope)).items).toHaveLength(1);
    const created = await createTableField({
      ...scope,
      body: {
        field_definition_id: "FLD-TEST-1",
        catalog_table_id: "CTB-TEST-1",
        data_type: "text",
      },
    });
    expect(created.id).toMatch(/^TFD-NEW/);
    const patched = await patchTableField({
      ...scope,
      fieldId: "TFD-1",
      body: { sort_order: 5 },
      rowVersion: 3,
    });
    expect(patched.row_version).toBe(4);
    await expect(
      deleteTableField({ ...scope, fieldId: "TFD-1", rowVersion: 4 }),
    ).resolves.toBeUndefined();
  });

  it("rejects a stale row_version with a 412 StandardApiError", async () => {
    server.use(
      ...standardEditorHandlers(
        makeEditorState({
          fields: [makeTableField({ id: "TFD-1", row_version: 2 })],
        }),
      ),
    );
    await expect(
      patchTableField({
        ...scope,
        fieldId: "TFD-1",
        body: { sort_order: 1 },
        rowVersion: 1,
      }),
    ).rejects.toMatchObject({ status: 412 });
  });
});

describe("values and nodes API", () => {
  it("lists values and surfaces a duplicate code as a 409 naming `code`", async () => {
    const state = makeEditorState({
      values: [makeValue({ id: "TFV-1", code: "A", table_field_id: "TFD-1" })],
    });
    server.use(...standardEditorHandlers(state));
    const fieldScope = { ...scope, fieldId: "TFD-1" };

    expect(await fetchFieldValues(fieldScope)).toHaveLength(1);
    const failure = await createFieldValue({
      ...fieldScope,
      body: { code: "A", label_he: "x" },
    }).catch((error: unknown) => error);
    expect(failure).toMatchObject({
      status: 409,
      fieldErrors: [{ path: "code" }],
    });
  });

  it("creates a node under a parent and deletes a value with If-Match", async () => {
    const state = makeEditorState({
      values: [makeValue({ id: "TFV-1", code: "A", table_field_id: "TFD-1" })],
      nodes: [
        makeNode({ id: "TFN-1", value_id: "TFV-1", table_field_id: "TFD-1" }),
      ],
    });
    server.use(...standardEditorHandlers(state));
    const fieldScope = { ...scope, fieldId: "TFD-1" };

    const node = await createFieldNode({
      ...fieldScope,
      body: { value_id: "TFV-1", parent_node_id: "TFN-1" },
    });
    expect(node.parent_node_id).toBe("TFN-1");
    await expect(
      deleteFieldValue({ ...fieldScope, valueId: "TFV-1", rowVersion: 1 }),
    ).resolves.toBeUndefined();
  });
});
