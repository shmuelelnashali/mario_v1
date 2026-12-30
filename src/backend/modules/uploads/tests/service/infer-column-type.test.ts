import { describe, expect, it } from "vitest";

import { inferPgType } from "../../service/infer-column-type";

describe("inferPgType", () => {
  it("picks bigint when every value is a whole number", () => {
    expect(inferPgType(["1", "-20", "300"])).toBe("bigint");
  });

  it("widens to double precision when any value has a fraction", () => {
    expect(inferPgType(["1", "2.5", "1e3"])).toBe("double precision");
  });

  it("reads true/false in any case as boolean", () => {
    expect(inferPgType(["true", "FALSE", "True"])).toBe("boolean");
  });

  it("falls back to text on any non-numeric value", () => {
    expect(inferPgType(["1", "2", "n/a"])).toBe("text");
  });

  it("keeps leading-zero codes as text so the zero survives", () => {
    expect(inferPgType(["01234", "56789"])).toBe("text");
  });

  it("ignores empty values and stays text when nothing is left", () => {
    expect(inferPgType(["", " ", "7"])).toBe("bigint");
    expect(inferPgType(["", ""])).toBe("text");
  });
});
