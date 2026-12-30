import { describe, expect, it } from "vitest";

import { errorFields } from "./error-fields";

describe("errorFields", () => {
  it("tells the root cause and leaves out the failed query's parameters", () => {
    const cause = Object.assign(new Error("relation is missing"), {
      code: "42P01",
    });
    const error = new Error("Failed query: insert\nparams: secret", { cause });

    const fields = errorFields(error);

    expect(fields).toMatchObject({
      type: "Error",
      message: "relation is missing",
      code: "42P01",
    });
    expect(fields.stack).toContain("error-fields.test.ts");
    expect(JSON.stringify(fields)).not.toContain("secret");
  });

  it("says only the type of what is not an error", () => {
    expect(errorFields("secret")).toEqual({ type: "string" });
  });

  it("does without a stack", () => {
    const error = new Error("plain");
    error.stack = undefined;

    expect(errorFields(error)).toEqual({
      type: "Error",
      message: "plain",
      stack: "",
    });
  });
});
