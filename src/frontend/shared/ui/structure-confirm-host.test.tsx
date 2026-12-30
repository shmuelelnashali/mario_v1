import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { StructureConfirmHost } from "./structure-confirm-host";
import { ApiProblemError } from "@/shared/api";
import { copy } from "@/shared/copy";
import { withStructureConfirm } from "@/shared/lib/structure-confirm";

const warning = () =>
  new ApiProblemError({
    status: 409,
    message: "datasets",
    fieldErrors: [
      { path: "confirm_structure_change", message: "datasets_exist" },
    ],
  });

describe("structure change confirmation", () => {
  it("asks first, then retries the write with the confirmation when accepted", async () => {
    render(<StructureConfirmHost />);
    const run = vi
      .fn<(isConfirmed: boolean) => Promise<string>>()
      .mockRejectedValueOnce(warning())
      .mockResolvedValueOnce("done");
    const user = userEvent.setup();

    const result = withStructureConfirm(run);
    await user.click(
      await screen.findByRole("button", {
        name: copy.common.structureConfirm.confirm,
      }),
    );

    await expect(result).resolves.toBe("done");
    expect(run.mock.calls).toEqual([[false], [true]]);
  });

  it("does not retry when the user cancels and rethrows the warning", async () => {
    render(<StructureConfirmHost />);
    const run = vi
      .fn<(isConfirmed: boolean) => Promise<string>>()
      .mockRejectedValue(warning());
    const user = userEvent.setup();

    const result = withStructureConfirm(run);
    const settled = expect(result).rejects.toBeInstanceOf(ApiProblemError);
    await user.click(
      await screen.findByRole("button", { name: copy.common.cancel }),
    );

    await settled;
    expect(run).toHaveBeenCalledTimes(1);
  });

  it("passes other failures straight through without asking", async () => {
    render(<StructureConfirmHost />);
    const failure = new ApiProblemError({ status: 409, message: "dup" });
    const run = vi.fn().mockRejectedValue(failure);

    await expect(withStructureConfirm(run)).rejects.toBe(failure);
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });
});
