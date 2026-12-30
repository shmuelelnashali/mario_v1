import { describe, expect, it } from "vitest";

import { ValidationError } from "../errors";
import {
  CSV_STRUCTURE_ERROR_DETAIL,
  isCsvCopyStructureError,
  rethrowCopyFailure,
} from "./staging-copy-errors";

describe("staging-copy-errors", () => {
  it("recognizes common Postgres CSV COPY messages", () => {
    expect(
      isCsvCopyStructureError(
        new Error("ERROR: extra data after last expected column"),
      ),
    ).toBe(true);
    expect(
      isCsvCopyStructureError(new Error('missing data for column "name"')),
    ).toBe(true);
    expect(
      isCsvCopyStructureError(new Error("unterminated CSV quoted field")),
    ).toBe(true);
    expect(
      isCsvCopyStructureError(
        new Error('invalid byte sequence for encoding "UTF8"'),
      ),
    ).toBe(true);
    expect(isCsvCopyStructureError(new Error("connection refused"))).toBe(
      false,
    );
  });

  it("maps structure errors to the stable ValidationError detail", () => {
    expect(() =>
      rethrowCopyFailure(new Error("extra data after last expected column")),
    ).toThrow(ValidationError);
    try {
      rethrowCopyFailure(new Error("extra data after last expected column"));
    } catch (error) {
      expect(error).toBeInstanceOf(ValidationError);
      expect((error as ValidationError).message).toBe(
        CSV_STRUCTURE_ERROR_DETAIL,
      );
    }
  });

  it("rethrows unrecognized errors unchanged", () => {
    const original = new Error("connection refused");
    expect(() => rethrowCopyFailure(original)).toThrow(original);
  });
});
