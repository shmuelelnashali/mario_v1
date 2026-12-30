import { describe, expect, it } from "vitest";

import { ConflictError, ValidationError } from "@/core/errors";

import {
  assertCanChangeKey,
  assertTransition,
  assertValidFieldKey,
} from "../../service/field-status";

describe("field status", () => {
  it("accepts valid field keys", () => {
    expect(assertValidFieldKey("source_id")).toBe("source_id");
    expect(assertValidFieldKey("a")).toBe("a");
  });

  it("rejects invalid field keys", () => {
    expect(() => assertValidFieldKey("Source")).toThrow(ValidationError);
    expect(() => assertValidFieldKey("1abc")).toThrow(ValidationError);
    expect(() => assertValidFieldKey("ab-cd")).toThrow(ValidationError);
  });

  it("blocks key changes after approval", () => {
    expect(() =>
      assertCanChangeKey("approved", "other_key", "source_id"),
    ).toThrow(ConflictError);
    expect(() =>
      assertCanChangeKey("proposed", "other_key", "source_id"),
    ).not.toThrow();
  });

  it("enforces status transitions", () => {
    expect(() => assertTransition("proposed", "approved")).not.toThrow();
    expect(() => assertTransition("proposed", "rejected")).not.toThrow();
    expect(() => assertTransition("rejected", "proposed")).not.toThrow();
    expect(() => assertTransition("approved", "retired")).not.toThrow();
    expect(() => assertTransition("approved", "proposed")).toThrow(
      ConflictError,
    );
    expect(() => assertTransition("retired", "approved")).toThrow(
      ConflictError,
    );
  });
});
