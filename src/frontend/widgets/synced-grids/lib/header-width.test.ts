import type { ColDef } from "ag-grid-community";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  createTextMeasure,
  headerWidth,
  withHeaderWidths,
} from "./header-width";

type Row = { name: string; height: number };

// 10px a character: easy numbers to read.
const measure = (text: string) => text.length * 10;

afterEach(() => {
  vi.restoreAllMocks();
});

describe("headerWidth", () => {
  it("adds padding and room for each header button to the text", () => {
    expect(headerWidth("abcd", 0, measure)).toBe(40 + 16 + 6);
    expect(headerWidth("abcd", 2, measure)).toBe(40 + 16 + 44 + 6);
  });

  it("rounds a fractional text width up", () => {
    expect(headerWidth("x", 0, () => 10.2)).toBe(11 + 16 + 6);
  });
});

describe("withHeaderWidths", () => {
  it("sizes a filtered column by its field, with its filter and menu buttons", () => {
    const [def] = withHeaderWidths<Row>(
      [{ field: "name", filter: "agTextColumnFilter" }],
      measure,
    );
    expect(def?.width).toBe(headerWidth("name", 2, measure));
  });

  it("leaves out the menu button of a column that turns it off", () => {
    const [def] = withHeaderWidths<Row>(
      [{ field: "name", suppressHeaderMenuButton: true }],
      measure,
    );
    expect(def?.width).toBe(headerWidth("name", 0, measure));
  });

  it("prefers headerName and counts an open column menu", () => {
    const [def] = withHeaderWidths<Row>(
      [
        {
          field: "height",
          headerName: "Building height",
          filter: "agNumberColumnFilter",
          suppressHeaderMenuButton: false,
        },
      ],
      measure,
    );
    expect(def?.width).toBe(headerWidth("Building height", 2, measure));
  });

  it("keeps a column's own width and skips one with no header text", () => {
    const fixed: ColDef<Row> = { field: "name", width: 40 };
    const unnamed: ColDef<Row> = { colId: "x" };
    expect(withHeaderWidths([fixed, unnamed], measure)).toEqual([
      fixed,
      unnamed,
    ]);
  });
});

describe("createTextMeasure", () => {
  it("measures in the given font on a canvas", () => {
    const context = { font: "", measureText: vi.fn(() => ({ width: 33 })) };
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(
      context as unknown as CanvasRenderingContext2D,
    );
    const measureText = createTextMeasure("600 12px Arial");
    expect(measureText("abc")).toBe(33);
    expect(context.font).toBe("600 12px Arial");
  });

  it("falls back to a per-character estimate without a canvas", () => {
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
    expect(createTextMeasure("600 12px Arial")("abc")).toBe(24);
  });
});
