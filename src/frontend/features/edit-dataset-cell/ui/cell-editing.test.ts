import type {
  ColDef,
  ICellEditorParams,
  IRichCellEditorParams,
  ValueFormatterParams,
} from "ag-grid-community";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";

import type { DatasetGridColumn, DatasetRow } from "@/entities/dataset";
import { copy } from "@/shared/copy";

import { server } from "../../../../../tests/msw/server";

import { withCellEditing } from "./cell-editing";

type Picker = IRichCellEditorParams<DatasetRow, string> & {
  value: string | null;
};

/** The params the grid would hand the picker for a cell. */
function pickerOf(def: ColDef<DatasetRow> | undefined, data: DatasetRow) {
  const params = def?.cellEditorParams as (
    params: Pick<ICellEditorParams<DatasetRow>, "data" | "value">,
  ) => Picker;
  return params({ data, value: data[def?.field ?? ""] });
}

/** The picker's values, waiting for them when they are fetched. */
async function valuesOf(picker: Picker): Promise<string[]> {
  const { values } = picker;
  if (typeof values !== "function") return values ?? [];
  return values({} as never);
}

function serveOptions(codes: string[]) {
  const requests: URL[] = [];
  server.use(
    http.get("/api/datasets/:datasetId/options", ({ request }) => {
      requests.push(new URL(request.url));
      return HttpResponse.json({
        items: codes.map((code) => ({
          code,
          present_in_table_ids: ["TBL-1"],
        })),
      });
    }),
  );
  return requests;
}

const row = (values: Record<string, unknown>): DatasetRow => ({
  row_id: "WRK-1",
  mario_id: "m-1",
  mario_cursor: "c",
  mario_selected: false,
  ...values,
});

const column = (
  id: string,
  edit: DatasetGridColumn["edit"],
): DatasetGridColumn => ({ id, filter_id: id, kind: "text", edit });

const columns = [
  column("mario_id", null),
  column("building_name", {
    fill_mode: "manual",
    data_type: "text",
    parent_id: null,
    labels: {},
    table_ids: ["CTB-1"],
  }),
  column("name", {
    fill_mode: "raw_column",
    data_type: "text",
    parent_id: null,
    labels: {},
  }),
  column("land_use", {
    fill_mode: "options",
    data_type: "text",
    parent_id: null,
    labels: { PUBLIC: "ציבורי" },
  }),
  column("use_type", {
    fill_mode: "options",
    data_type: "text",
    parent_id: "land_use",
    labels: { EDUCATION: "חינוך", HEALTH: "בריאות" },
  }),
];
const defs: ColDef<DatasetRow>[] = columns.map((each) => ({
  field: each.id,
}));

const editor = { canEdit: true, canApprove: false };
const lead = { canEdit: false, canApprove: true };

function editing(permissions = editor) {
  const [id, name, mapped, landUse, useType] = withCellEditing(defs, {
    datasetId: "DST-1",
    columns,
    permissions,
  });
  return { id, name, mapped, landUse, useType };
}

describe("withCellEditing", () => {
  it("leaves read-only columns untouched", () => {
    expect(editing().id).toEqual({ field: "mario_id" });
  });

  it.each([
    ["ready", true, false],
    ["sent", false, true],
    ["approved", false, false],
  ])(
    "opens the cells of a %s row by who edits it",
    (status, forEditor, forLead) => {
      const isOpen = (permissions: typeof editor) =>
        (
          editing(permissions).name?.editable as (params: {
            data: Record<string, unknown>;
          }) => boolean
        )({ data: { entity_status: status } });
      expect(isOpen(editor)).toBe(forEditor);
      expect(isOpen(lead)).toBe(forLead);
    },
  );

  it.each([
    ["CTB-1", true],
    ["CTB-2", false],
    [null, true],
  ])(
    "on a row of table %s, opens a field only that table has: %s",
    (table, isOpen) => {
      const editable = editing().name?.editable as (params: {
        data: Record<string, unknown>;
      }) => boolean;
      expect(
        editable({ data: { entity_status: "ready", target_table_id: table } }),
      ).toBe(isOpen);
    },
  );

  it("edits a free field as text", () => {
    expect(editing().name).toMatchObject({
      editable: expect.any(Function) as unknown,
      cellEditor: "agTextCellEditor",
    });
  });

  it("edits a field mapped from a raw column as text too", () => {
    expect(editing().mapped).toMatchObject({
      editable: expect.any(Function) as unknown,
      cellEditor: "agTextCellEditor",
    });
  });

  it("edits a list field in the picker and shows its labels", () => {
    const landUse = editing().landUse;
    expect(landUse).toMatchObject({
      editable: expect.any(Function) as unknown,
      cellEditor: "agRichSelectCellEditor",
    });
    const format = landUse?.valueFormatter as (
      params: Pick<ValueFormatterParams<DatasetRow>, "value">,
    ) => string;
    expect(format({ value: "PUBLIC" })).toBe("ציבורי");
    expect(format({ value: "UNKNOWN" })).toBe("UNKNOWN");
    expect(format({ value: null })).toBe("");
  });

  it("lists the codes the row's parents allow, by Hebrew label", async () => {
    const requests = serveOptions(["EDUCATION", "HEALTH"]);
    const picker = pickerOf(
      editing().useType,
      row({ land_use: "PUBLIC", target_table_id: "TBL-1" }),
    );

    expect(await valuesOf(picker)).toEqual(["EDUCATION", "HEALTH"]);
    expect(requests[0]?.searchParams.get("parent.land_use")).toBe("PUBLIC");
    expect(requests[0]?.searchParams.get("target_table_id")).toBe("TBL-1");
    expect(picker.formatValue?.("HEALTH")).toBe("בריאות");
    expect(picker.value).toBeNull();
  });

  it("marks a filled cell's value and offers to clear it first", async () => {
    serveOptions(["EDUCATION", "HEALTH"]);
    const picker = pickerOf(editing().useType, row({ use_type: "HEALTH" }));

    const values = await valuesOf(picker);

    expect(picker.value).toBe("HEALTH");
    expect(values).toEqual(["", "EDUCATION", "HEALTH"]);
    expect(picker.formatValue?.(values[0])).toBe(
      copy.processing.cellEdit.clear,
    );
  });

  it("offers nothing when the options fail to load", async () => {
    server.use(
      http.get("/api/datasets/:datasetId/options", () =>
        HttpResponse.json(
          { type: "about:blank", title: "x", status: 500 },
          { status: 500 },
        ),
      ),
    );
    const picker = pickerOf(editing().useType, row({}));

    expect(await valuesOf(picker)).toEqual([]);
  });

  it("picks a table by name, in name order", async () => {
    const tables: DatasetGridColumn = {
      ...column("target_table_id", null),
      value_labels: { "CTB-2": "מבנים", "CTB-1": "גנים" },
    };
    const [target] = withCellEditing([{ field: "target_table_id" }], {
      datasetId: "DST-1",
      columns: [tables],
      permissions: editor,
    });
    const picker = pickerOf(target, row({ target_table_id: "CTB-2" }));

    expect(target).toMatchObject({
      editable: expect.any(Function) as unknown,
      cellEditor: "agRichSelectCellEditor",
    });
    expect(await valuesOf(picker)).toEqual(["", "CTB-1", "CTB-2"]);
    expect(picker.formatValue?.("CTB-1")).toBe("גנים");
    expect(picker.value).toBe("CTB-2");
  });
});
