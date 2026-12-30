import { describe, expect, it, vi } from "vitest";

import { applyProblemToForm } from "./apply-problem-to-form";
import { ApiProblemError } from "./problem";

type Form = { name: string; label: string };

const messages = {
  conflict: "taken",
  conflictGeneric: "conflicts",
  validation: "invalid",
  fallback: () => "fallback",
};

function run(error: unknown, options: { isUnnamedConflictOnField: boolean }) {
  const setError = vi.fn();
  const result = applyProblemToForm<Form>({
    error,
    setError,
    fieldMap: { name: "name", label: "label" },
    conflictField: "name",
    messages,
    ...options,
  });
  return { result, setError };
}

describe("applyProblemToForm", () => {
  it("puts a named 409 on the conflict field and other mapped fields get the generic text", () => {
    const { result, setError } = run(
      new ApiProblemError({
        status: 409,
        message: "x",
        fieldErrors: [
          { path: "name", message: "a" },
          { path: "label", message: "b" },
        ],
      }),
      { isUnnamedConflictOnField: false },
    );
    expect(result).toBeNull();
    expect(setError).toHaveBeenCalledWith("name", { message: "taken" });
    expect(setError).toHaveBeenCalledWith("label", { message: "conflicts" });
  });

  it("handles an unnamed 409 on the field or as an alert, per endpoint", () => {
    const conflict = new ApiProblemError({ status: 409, message: "x" });
    const onField = run(conflict, { isUnnamedConflictOnField: true });
    expect(onField.result).toBeNull();
    expect(onField.setError).toHaveBeenCalledWith("name", { message: "taken" });

    const asAlert = run(conflict, { isUnnamedConflictOnField: false });
    expect(asAlert.result).toBe("conflicts");
    expect(asAlert.setError).not.toHaveBeenCalled();
  });

  it("maps 422 field errors, or returns the validation alert when none match", () => {
    const mapped = run(
      new ApiProblemError({
        status: 422,
        message: "x",
        fieldErrors: [{ path: "label", message: "bad" }],
      }),
      { isUnnamedConflictOnField: false },
    );
    expect(mapped.result).toBeNull();
    expect(mapped.setError).toHaveBeenCalledWith("label", {
      message: "invalid",
    });

    const unmapped = run(
      new ApiProblemError({
        status: 422,
        message: "x",
        fieldErrors: [{ path: "other", message: "bad" }],
      }),
      { isUnnamedConflictOnField: false },
    );
    expect(unmapped.result).toBe("invalid");
  });

  it("uses the fallback for other statuses and non-API errors", () => {
    expect(
      run(new ApiProblemError({ status: 500, message: "x" }), {
        isUnnamedConflictOnField: false,
      }).result,
    ).toBe("fallback");
    expect(
      run(new Error("boom"), { isUnnamedConflictOnField: false }).result,
    ).toBe("fallback");
  });
});
