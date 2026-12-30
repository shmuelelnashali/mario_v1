import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { TooltipProvider } from "@/shared/ui/tooltip";

import { CellTooltip } from "./cell-tooltip";

const cell = {
  rect: new DOMRect(10, 20, 80, 24),
  text: "✗ שדה חובה\n⚠ טקסט ארוך מדי",
};

function renderTooltip(props: Parameters<typeof CellTooltip>[0]) {
  return render(
    <TooltipProvider>
      <CellTooltip {...props} />
    </TooltipProvider>,
  );
}

describe("CellTooltip", () => {
  afterEach(() => {
    cleanup();
  });

  it("shows the hovered cell's messages in the app's tooltip", () => {
    renderTooltip({ cell, isOpen: true, onClose: () => {} });
    expect(screen.getByRole("tooltip")).toHaveTextContent("שדה חובה");
  });

  it("shows nothing when no cell is hovered", () => {
    renderTooltip({ cell: null, isOpen: false, onClose: () => {} });
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
  });
});
