import { describe, expect, it } from "vitest";
import { decodeTime, isValid } from "ulid";

import { createSystemId, formatDisplayId } from "./ids";

describe("createSystemId", () => {
  it("creates a branded PREFIX-ULID id", () => {
    const id = createSystemId("MAR");
    expect(id.startsWith("MAR-")).toBe(true);
    expect(formatDisplayId(id)).toBe(id);

    const body = id.slice("MAR-".length);
    expect(isValid(body)).toBe(true);
    expect(decodeTime(body)).toBeGreaterThan(1_700_000_000_000);
  });

  it("uses distinct prefixes", () => {
    expect(createSystemId("USR").startsWith("USR-")).toBe(true);
    expect(createSystemId("TEM").startsWith("TEM-")).toBe(true);
  });
});
