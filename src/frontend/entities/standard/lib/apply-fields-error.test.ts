import { describe, expect, it, vi } from "vitest";

import { FieldsApiError } from "../api/fields-api-error";
import { applyFieldsError } from "./apply-fields-error";
import { copy } from "@/shared/copy";

type FormValues = {
  key: string;
  label_he: string;
};

describe("applyFieldsError", () => {
  it("maps a key 409 onto the conflict field", () => {
    const setError = vi.fn();
    const message = applyFieldsError<FormValues>({
      error: new FieldsApiError({
        status: 409,
        message: "Key taken",
        fieldErrors: [{ path: "key", message: "taken" }],
      }),
      setError,
      fieldMap: { key: "key", label_he: "label_he" },
      conflictField: "key",
    });

    expect(message).toBeNull();
    expect(setError).toHaveBeenCalledWith("key", {
      message: copy.standard.library.errors.conflict,
    });
  });

  it("returns a generic conflict alert when 409 is not about the key", () => {
    const setError = vi.fn();
    const message = applyFieldsError<FormValues>({
      error: new FieldsApiError({
        status: 409,
        message: "Invalid transition",
      }),
      setError,
      fieldMap: { key: "key", label_he: "label_he" },
      conflictField: "key",
    });

    expect(message).toBe(copy.standard.library.errors.conflictGeneric);
    expect(setError).not.toHaveBeenCalled();
  });
});
