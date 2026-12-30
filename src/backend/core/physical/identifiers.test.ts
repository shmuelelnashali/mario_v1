import { describe, expect, it } from "vitest";

import { ValidationError } from "@/core/errors";

import {
  assertSafeSqlIdent,
  quoteIdent,
  toPhysicalColumnName,
} from "./identifiers";

describe("physical identifiers", () => {
  it("quotes safe identifiers", () => {
    expect(quoteIdent("road_name")).toBe('"road_name"');
  });

  it("rejects unsafe identifiers", () => {
    expect(() => assertSafeSqlIdent("Robert'); DROP TABLE")).toThrow();
    expect(() => assertSafeSqlIdent("1abc")).toThrow();
    expect(() => quoteIdent('x"; DROP TABLE y; --')).toThrow(ValidationError);
  });

  it("normalizes source column names", () => {
    expect(toPhysicalColumnName("Road Name", 0)).toBe("road_name");
    expect(toPhysicalColumnName("123", 2)).toMatch(/^c_/);
  });
});
