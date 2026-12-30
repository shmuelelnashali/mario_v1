import { describe, expect, it } from "vitest";

import { createSystemId } from "./create-system-id";

describe("createSystemId", () => {
  it("matches PREFIX-ULID format expected by gen_system_id", () => {
    const id = createSystemId("DST");
    expect(id.startsWith("DST-")).toBe(true);
    expect(id.slice(4)).toHaveLength(26);
    expect(id.slice(4)).toMatch(/^[0-9A-Z]+$/);
    expect(id.slice(4)).not.toMatch(/[ILOU]/);
  });
});
