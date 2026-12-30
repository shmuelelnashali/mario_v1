import { http, HttpResponse } from "msw";
import { toast } from "sonner";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { DatasetRow } from "@/entities/dataset";
import { copy } from "@/shared/copy";

import { server } from "../../../../../tests/msw/server";

import { submitCellEdit } from "./submit-cell-edit";

vi.mock("sonner", () => ({ toast: { error: vi.fn(), warning: vi.fn() } }));

const DATASET_ID = "DST-01JD0000000000000000000000";
const CELL_URL = "/api/datasets/:datasetId/rows/:rowId/cells/:fieldKey";

const data: DatasetRow = {
  row_id: "WRK-1",
  mario_id: "m-1",
  mario_cursor: "c",
  mario_selected: false,
  row_version: 2,
};

const edit = (newValue: unknown, oldValue: unknown = null) => ({
  data,
  colDef: { field: "use_detail" },
  oldValue,
  newValue,
});

const problem = (status: number) =>
  HttpResponse.json({ type: "about:blank", title: "x", status }, { status });

describe("submitCellEdit", () => {
  beforeEach(() => {
    vi.mocked(toast.error).mockClear();
    vi.mocked(toast.warning).mockClear();
  });

  it("saves an invalid value and warns with each failed check", async () => {
    server.use(
      http.patch(CELL_URL, () =>
        HttpResponse.json({
          row_id: "WRK-1",
          field_key: "floors",
          value: "55",
          row_version: 3,
          validation_issues: [
            {
              field: "floors",
              rule_id: "VLR-RANGE",
              check: "range",
              severity: "error",
              reason: "too_big",
              value: "55",
              limit: 40,
            },
          ],
        }),
      ),
    );
    const onSaved = vi.fn();

    await submitCellEdit(DATASET_ID, edit("55"), onSaved);

    expect(onSaved).toHaveBeenCalledOnce();
    expect(toast.warning).toHaveBeenCalledWith(
      copy.processing.validation.savedWithIssues,
      { description: "✗ ערך גדול מדי – «floors» הוא 55, והמקסימום הוא 40" },
    );
  });

  it("does not warn when the row passes its checks", async () => {
    server.use(
      http.patch(CELL_URL, () =>
        HttpResponse.json({
          row_id: "WRK-1",
          field_key: "floors",
          value: "5",
          row_version: 3,
          validation_issues: [],
        }),
      ),
    );

    await submitCellEdit(DATASET_ID, edit("5"), vi.fn());

    expect(toast.warning).not.toHaveBeenCalled();
  });

  it("writes the new value and reloads the grid", async () => {
    let field: unknown;
    server.use(
      http.patch(CELL_URL, ({ params }) => {
        field = params.fieldKey;
        return HttpResponse.json({
          row_id: "WRK-1",
          field_key: "use_detail",
          value: "SCHOOL",
          row_version: 3,
        });
      }),
    );
    const onSaved = vi.fn();

    await submitCellEdit(DATASET_ID, edit("SCHOOL"), onSaved);

    expect(field).toBe("use_detail");
    expect(onSaved).toHaveBeenCalledOnce();
    expect(toast.error).not.toHaveBeenCalled();
  });

  it("sends nothing when the value did not change", async () => {
    const onSaved = vi.fn();
    let hasRequested = false;
    server.use(
      http.patch(CELL_URL, () => {
        hasRequested = true;
        return problem(500);
      }),
    );

    await submitCellEdit(DATASET_ID, edit(" SCHOOL ", "SCHOOL"), onSaved);

    expect(hasRequested).toBe(false);
    expect(onSaved).not.toHaveBeenCalled();
  });

  it("reloads and explains when the row changed meanwhile", async () => {
    server.use(http.patch(CELL_URL, () => problem(412)));
    const onSaved = vi.fn();

    await submitCellEdit(DATASET_ID, edit("SCHOOL"), onSaved);

    expect(toast.error).toHaveBeenCalledWith(copy.processing.cellEdit.staleRow);
    expect(onSaved).toHaveBeenCalledOnce();
  });

  it("reports a rejected value without reloading", async () => {
    server.use(http.patch(CELL_URL, () => problem(422)));
    const onSaved = vi.fn();

    await submitCellEdit(DATASET_ID, edit("abc"), onSaved);

    expect(toast.error).toHaveBeenCalledWith(
      copy.processing.cellEdit.saveFailed,
    );
    expect(onSaved).not.toHaveBeenCalled();
  });
});
