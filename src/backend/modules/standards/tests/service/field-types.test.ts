import { describe, expect, it } from "vitest";

import { dataTypeSchema } from "../../schemas";
import {
  buildFieldTypesOptions,
  castKind,
  convertValue,
  isValidValueForType,
} from "../../service/field-types";

const TYPES = dataTypeSchema.options;

describe("castKind matrix", () => {
  it("covers every from→to cell", () => {
    for (const from of TYPES) {
      for (const to of TYPES) {
        const kind = castKind(from, to);
        expect(["always", "by_value", "never"]).toContain(kind);
      }
    }
  });

  it("same type is always", () => {
    for (const t of TYPES) {
      expect(castKind(t, t)).toBe("always");
    }
  });

  it("anything → text is always", () => {
    for (const from of TYPES) {
      expect(castKind(from, "text")).toBe("always");
    }
  });

  it("text → non-text is by_value", () => {
    for (const to of TYPES) {
      if (to === "text") continue;
      expect(castKind("text", to)).toBe("by_value");
    }
  });

  it("numeric widen is always; narrow is by_value", () => {
    expect(castKind("short", "long")).toBe("always");
    expect(castKind("short", "double")).toBe("always");
    expect(castKind("long", "double")).toBe("always");
    expect(castKind("long", "short")).toBe("by_value");
    expect(castKind("double", "short")).toBe("by_value");
  });

  it("incompatible pairs are never", () => {
    expect(castKind("date", "short")).toBe("never");
    expect(castKind("bool", "guid")).toBe("never");
    expect(castKind("guid", "wkt")).toBe("never");
    expect(castKind("wkt", "bool")).toBe("never");
    expect(castKind("short", "date")).toBe("never");
  });
});

describe("convertValue", () => {
  it("converts text to short when value fits", () => {
    expect(convertValue({ value: "42", from: "text", to: "short" })).toEqual({
      ok: true,
      value: "42",
    });
  });

  it("rejects text to short when value does not fit", () => {
    expect(convertValue({ value: "abc", from: "text", to: "short" }).ok).toBe(
      false,
    );
    expect(convertValue({ value: "40000", from: "text", to: "short" }).ok).toBe(
      false,
    );
  });

  it("converts short to text always", () => {
    expect(convertValue({ value: "7", from: "short", to: "text" })).toEqual({
      ok: true,
      value: "7",
    });
  });

  it("rejects never conversions", () => {
    expect(
      convertValue({ value: "2020-01-01", from: "date", to: "short" }).ok,
    ).toBe(false);
  });

  it("normalizes bool", () => {
    expect(convertValue({ value: "yes", from: "text", to: "bool" })).toEqual({
      ok: true,
      value: "true",
    });
  });

  it("respects text max_length", () => {
    expect(
      convertValue({
        value: "hello",
        from: "guid",
        to: "text",
        toParams: { max_length: 3 },
      }).ok,
    ).toBe(false);
  });

  it("validates guid", () => {
    expect(
      convertValue({
        value: "550e8400-e29b-41d4-a716-446655440000",
        from: "text",
        to: "guid",
      }).ok,
    ).toBe(true);
    expect(
      convertValue({ value: "not-a-guid", from: "text", to: "guid" }).ok,
    ).toBe(false);
  });

  it("validates wkt geometry_type", () => {
    expect(
      convertValue({
        value: "POINT (1 2)",
        from: "text",
        to: "wkt",
        toParams: { geometry_type: "point" },
      }).ok,
    ).toBe(true);
    expect(
      convertValue({
        value: "LINESTRING (0 0, 1 1)",
        from: "text",
        to: "wkt",
        toParams: { geometry_type: "point" },
      }).ok,
    ).toBe(false);
  });
});

describe("isValidValueForType", () => {
  it("accepts empty as valid", () => {
    expect(isValidValueForType("", "guid")).toBe(true);
  });

  it("checks date format", () => {
    expect(isValidValueForType("2020-01-01", "date")).toBe(true);
    expect(isValidValueForType("01/01/2020", "date")).toBe(false);
  });
});

describe("buildFieldTypesOptions", () => {
  it("includes all types and a full matrix", () => {
    const fieldTypes = buildFieldTypesOptions();
    expect(fieldTypes.data_types).toHaveLength(TYPES.length);
    for (const from of TYPES) {
      for (const to of TYPES) {
        expect(fieldTypes.cast_matrix[from][to]).toBe(castKind(from, to));
      }
    }
  });

  it("describes every type_params field in a JSON Schema that matches the name list", () => {
    const fieldTypes = buildFieldTypesOptions();
    for (const type of TYPES) {
      const schema = fieldTypes.type_params_schema[type] as {
        properties: Record<string, unknown>;
      };
      expect(Object.keys(schema.properties).sort()).toEqual(
        (fieldTypes.type_params[type] ?? [])
          .map((name) => name.replace("?", ""))
          .sort(),
      );
    }
  });

  it("exposes bounds and closed value sets for the UI form", () => {
    const { type_params_schema: schemas } = buildFieldTypesOptions();
    const text = schemas.text as {
      properties: { max_length: { type: string; exclusiveMinimum: number } };
    };
    expect(text.properties.max_length).toMatchObject({
      type: "integer",
      exclusiveMinimum: 0,
    });
    const wkt = schemas.wkt as {
      properties: { geometry_type: { enum: string[]; default: string } };
    };
    expect(wkt.properties.geometry_type.enum).toContain("multipolygon");
    expect(wkt.properties.geometry_type.default).toBe("any");
    const date = schemas.date as {
      properties: { with_time: { type: string } };
    };
    expect(date.properties.with_time.type).toBe("boolean");
  });
});
