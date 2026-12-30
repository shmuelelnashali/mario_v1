import { describe, expect, it } from "vitest";

import { redactRecord, shouldRedactKey } from "./redact";

describe("redact", () => {
  it("matches sensitive keys case-insensitively", () => {
    expect(shouldRedactKey("password")).toBe(true);
    expect(shouldRedactKey("Password")).toBe(true);
    expect(shouldRedactKey("refresh_token")).toBe(true);
    expect(shouldRedactKey("Authorization")).toBe(true);
    expect(shouldRedactKey("email")).toBe(false);
  });

  it("redacts nested sensitive fields including arrays", () => {
    const result = redactRecord({
      email: "a@b.co",
      password: "secret",
      nested: { access_token: "tok", ok: 1 },
      items: [{ refresh_token: "r", id: 1 }],
    });

    expect(result).toEqual({
      email: "a@b.co",
      password: "[Redacted]",
      nested: { access_token: "[Redacted]", ok: 1 },
      items: [{ refresh_token: "[Redacted]", id: 1 }],
    });
  });
});
