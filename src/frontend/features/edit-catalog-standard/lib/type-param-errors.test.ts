import { describe, expect, it } from "vitest";

import { typeParamErrors } from "./type-param-errors";
import { StandardApiError } from "@/entities/standard";
import { copy } from "@/shared/copy";

describe("typeParamErrors", () => {
  it("keys server errors by param name and ignores other paths", () => {
    const error = new StandardApiError({
      status: 422,
      message: "x",
      fieldErrors: [
        { path: "type_params.max_length", message: "bad" },
        { path: "physical_name", message: "bad" },
      ],
    });
    expect(typeParamErrors(error)).toEqual({
      max_length: copy.standard.editor.errors.validation,
    });
  });

  it("is empty for non-API errors", () => {
    expect(typeParamErrors(new Error("boom"))).toEqual({});
  });
});
