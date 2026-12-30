import type { ColDef } from "ag-grid-community";

// The header's own horizontal padding, both sides (the theme's 8px each).
const HEADER_PADDING = 16;
// One header button (the filter icon or the column menu): a 12px icon and
// the gap before it.
const HEADER_BUTTON = 22;
// Rounding and a capital first letter (AG Grid capitalizes the field name):
// enough that a header never ends in an ellipsis.
const SLACK = 6;
// Where the browser cannot measure (no canvas): a 12px bold Latin letter.
const FALLBACK_CHAR_WIDTH = 8;

/** The rendered width of a header's text, in pixels. */
export type MeasureText = (text: string) => number;

/** Measure text in the header's font, on an off-screen canvas. */
export function createTextMeasure(font: string): MeasureText {
  const context = document.createElement("canvas").getContext("2d");
  if (!context) {
    return (text) => text.length * FALLBACK_CHAR_WIDTH;
  }
  context.font = font;
  return (text) => context.measureText(text).width;
}

/** A column wide enough for its header: text, padding and buttons. */
export function headerWidth(
  text: string,
  buttons: number,
  measure: MeasureText,
): number {
  return (
    Math.ceil(measure(text)) + HEADER_PADDING + buttons * HEADER_BUTTON + SLACK
  );
}

/**
 * Size each column to its header text. The header is known up front and is
 * the same on every page, unlike the cells, of which the grid holds one block.
 * A column that sets its own width (the selection box) keeps it.
 */
export function withHeaderWidths<TData>(
  defs: ColDef<TData>[],
  measure: MeasureText,
): ColDef<TData>[] {
  return defs.map((def) => {
    const text = def.headerName ?? def.field;
    if (text === undefined || def.width !== undefined) {
      return def;
    }
    // The grids show the column menu unless a column turns it off.
    const buttons =
      (def.filter ? 1 : 0) + (def.suppressHeaderMenuButton === true ? 0 : 1);
    return { ...def, width: headerWidth(String(text), buttons, measure) };
  });
}
