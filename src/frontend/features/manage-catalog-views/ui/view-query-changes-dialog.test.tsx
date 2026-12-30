import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ViewQueryChangesDialog } from "./view-query-changes-dialog";
import { copy } from "@/shared/copy";

afterEach(() => {
  cleanup();
});

describe("ViewQueryChangesDialog", () => {
  it("shows SQL changes left to right and stays open while saving", async () => {
    const onCancel = vi.fn();
    const user = userEvent.setup();
    render(
      <ViewQueryChangesDialog
        changes={[
          {
            label: copy.catalogs.views.form.sql,
            before: "",
            after: "SELECT 2",
            isCode: true,
          },
        ]}
        isSaving
        onCancel={onCancel}
        onConfirm={() => undefined}
      />,
    );

    expect(screen.getByText("SELECT 2")).toHaveAttribute("dir", "ltr");
    expect(
      screen.getByText(copy.catalogs.views.form.changesBlank),
    ).not.toHaveAttribute("dir");
    expect(
      screen.getByRole("list", { name: copy.catalogs.views.form.changesList }),
    ).toHaveAttribute("tabindex", "0");
    expect(
      screen.getByRole("button", { name: copy.common.saving }),
    ).toBeDisabled();
    await user.keyboard("{Escape}");
    expect(onCancel).not.toHaveBeenCalled();
  });
});
