import { describe, expect, it } from "vitest";

import { FieldsApiError } from "../api/fields-api-error";
import { fieldsErrorMessage } from "./fields-error-message";
import { copy } from "@/shared/copy";

const errors = copy.standard.library.errors;

function problem(status: number, fieldPath?: string) {
  return new FieldsApiError({
    status,
    message: "server text that must never reach the user",
    fieldErrors: fieldPath ? [{ path: fieldPath, message: "x" }] : undefined,
  });
}

describe("fieldsErrorMessage", () => {
  it.each([
    [404, errors.notFound],
    [403, errors.forbidden],
    [412, errors.stale],
    [422, errors.validation],
  ])("maps status %i to its copy message", (status, expected) => {
    expect(fieldsErrorMessage(problem(status))).toBe(expected);
  });

  it("tells a duplicate key (409 pointing at key) from other conflicts", () => {
    expect(fieldsErrorMessage(problem(409, "key"))).toBe(errors.conflict);
    expect(fieldsErrorMessage(problem(409))).toBe(errors.conflictGeneric);
    expect(
      fieldsErrorMessage(
        new FieldsApiError({
          status: 409,
          message: "Field key already exists",
        }),
      ),
    ).toBe(errors.conflictGeneric);
  });

  it("never shows server or English fallback text for other failures", () => {
    expect(fieldsErrorMessage(problem(500))).toBe(errors.generic);
    expect(fieldsErrorMessage(new Error("boom"))).toBe(errors.generic);
  });
});
