import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { copy } from "@/shared/copy";

import { ConfirmSelectionEdit } from "./confirm-selection-edit";

const text = copy.processing.cellEdit.selection;

const edit = {
  fieldKey: "status",
  columnName: "סטטוס",
  value: "PLANNED",
  valueText: "PLANNED",
  count: 1234,
};

function renderDialog() {
  const onConfirm = vi.fn();
  const onCancel = vi.fn();
  render(
    <ConfirmSelectionEdit
      edit={edit}
      isPending={false}
      onCancel={onCancel}
      onConfirm={onConfirm}
    />,
  );
  return { onConfirm, onCancel };
}

describe("ConfirmSelectionEdit", () => {
  it("says how many rows the edit covers and what it writes", () => {
    renderDialog();

    const dialog = screen.getByRole("alertdialog", { name: text.title });
    expect(dialog).toHaveTextContent((1234).toLocaleString());
    expect(dialog).toHaveTextContent("סטטוס");
    expect(dialog).toHaveTextContent("PLANNED");
  });

  it("confirms on Enter", async () => {
    const { onConfirm, onCancel } = renderDialog();

    await userEvent.keyboard("{Enter}");

    expect(onConfirm).toHaveBeenCalledOnce();
    expect(onCancel).not.toHaveBeenCalled();
  });

  it("cancels on Escape", async () => {
    const { onConfirm, onCancel } = renderDialog();

    await userEvent.keyboard("{Escape}");

    expect(onCancel).toHaveBeenCalledOnce();
    expect(onConfirm).not.toHaveBeenCalled();
  });
});
