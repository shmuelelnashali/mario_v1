import { act, renderHook } from "@testing-library/react";
import type { CellMouseOverEvent } from "ag-grid-community";
import { describe, expect, it } from "vitest";

import type { DatasetRow } from "@/entities/dataset";

import { useCellTooltip } from "./use-cell-tooltip";

const required = {
  field: "name",
  rule_id: "R",
  check: "required",
  severity: "error",
  reason: "empty",
  value: null,
};

function hover(field: string, issues: unknown[]) {
  const cell = document.createElement("div");
  cell.className = "ag-cell";
  const text = document.createElement("span");
  cell.append(text);
  return {
    colDef: { field },
    data: { row_id: "WRK-1", validation_issues: issues },
    event: { target: text },
  } as unknown as CellMouseOverEvent<DatasetRow>;
}

describe("useCellTooltip", () => {
  it("opens over a cell that has messages", () => {
    const { result } = renderHook(() => useCellTooltip());
    act(() => {
      result.current.onCellMouseOver(hover("name", [required]));
    });
    expect(result.current.isOpen).toBe(true);
    expect(result.current.cell?.text).toContain("שדה חובה");
  });

  it("stays closed over a valid cell", () => {
    const { result } = renderHook(() => useCellTooltip());
    act(() => {
      result.current.onCellMouseOver(hover("name", []));
    });
    expect(result.current.isOpen).toBe(false);
    expect(result.current.cell).toBeNull();
  });

  it("closes on leaving, keeping the cell so it fades out in place", () => {
    const { result } = renderHook(() => useCellTooltip());
    act(() => {
      result.current.onCellMouseOver(hover("name", [required]));
    });
    act(() => {
      result.current.close();
    });
    expect(result.current.isOpen).toBe(false);
    expect(result.current.cell).not.toBeNull();
  });
});
