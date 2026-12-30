import { cleanup, render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import type { ICellRendererParams } from "ag-grid-community";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { DatasetRow } from "@/entities/dataset";
import { copy } from "@/shared/copy";
import { TooltipProvider } from "@/shared/ui/tooltip";

import { RowStatusCell } from "./row-status-cell";
import type { RowStatusGridContext } from "./row-status-cell";

const text = copy.processing.rowStatus;

function renderCell(
  entityStatus: string,
  canApprove = false,
  approvalNote: string | null = null,
) {
  const context: RowStatusGridContext = {
    datasetId: "DST-1",
    permissions: { canEdit: true, canApprove },
    onRowMoved: vi.fn(),
    onReturnRow: vi.fn(),
  };
  const params = {
    data: {
      row_id: "WRK-1",
      entity_status: entityStatus,
      approval_note: approvalNote,
    },
    context,
  } as unknown as ICellRendererParams<
    DatasetRow,
    unknown,
    RowStatusGridContext
  >;
  render(
    <TooltipProvider>
      <RowStatusCell {...params} />
    </TooltipProvider>,
  );
}

describe("RowStatusCell", () => {
  afterEach(() => {
    cleanup();
  });

  it("shows a sent row as sent, with a button to take it back", () => {
    renderCell("sent");
    expect(screen.getByText(text.sent)).toBeVisible();
    expect(
      screen.getByRole("button", { name: text.withdrawHint }),
    ).toBeEnabled();
  });

  it("shows send disabled on a row that is not ready", () => {
    renderCell("tagged");
    expect(
      screen.getByRole("button", { name: text.actions.send }),
    ).toBeDisabled();
  });

  it("lets a ready row be sent", () => {
    renderCell("ready");
    expect(
      screen.getByRole("button", { name: text.actions.send }),
    ).toBeEnabled();
  });

  it("tells an editor an approved row is approved", () => {
    renderCell("approved");
    expect(screen.getByText(text.approved)).toBeVisible();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("shows a team lead an approved row as approved, with a button to reopen it", () => {
    renderCell("approved", true);
    expect(screen.getByText(text.approved)).toBeVisible();
    expect(screen.getByRole("button", { name: text.reopenHint })).toBeEnabled();
  });

  it("shows the team lead's note when its icon is clicked", async () => {
    renderCell("returned", false, "חסר סוג נכס");
    await userEvent.click(screen.getByRole("button", { name: text.noteHint }));
    expect(
      await screen.findAllByText(`${text.noteHint}: חסר סוג נכס`),
    ).not.toHaveLength(0);
  });

  it("shows no note icon on a row without a note", () => {
    renderCell("returned");
    expect(screen.queryByRole("button", { name: text.noteHint })).toBeNull();
  });
});
