import { describe, expect, it } from "vitest";

import {
  minimumFor,
  summarizeTypeParams,
  toTypeParamsSchema,
} from "./type-params-schema";

describe("summarizeTypeParams", () => {
  it("renders the documented shapes", () => {
    expect(summarizeTypeParams("text", { max_length: 50 })).toBe("text (50)");
    expect(summarizeTypeParams("double", { precision: 10, scale: 2 })).toBe(
      "double (10,2)",
    );
    expect(
      summarizeTypeParams("wkt", { geometry_type: "line", srid: 2039 }),
    ).toBe("wkt · line · 2039");
  });

  it("ignores target_storage and shows the bare type when nothing is set", () => {
    expect(summarizeTypeParams("guid", { target_storage: { a: 1 } })).toBe(
      "guid",
    );
    expect(summarizeTypeParams("text", {})).toBe("text");
  });
});

describe("type params schema helpers", () => {
  it("turns an exclusive minimum into the first valid integer", () => {
    expect(minimumFor({ type: "integer", exclusiveMinimum: 0 })).toBe(1);
    expect(minimumFor({ type: "integer", minimum: 0 })).toBe(0);
    expect(minimumFor({ type: "integer" })).toBeUndefined();
  });

  it("tolerates a missing or malformed schema", () => {
    expect(toTypeParamsSchema(undefined).properties).toEqual({});
    expect(toTypeParamsSchema({ properties: 3 }).properties).toEqual({});
  });
});
