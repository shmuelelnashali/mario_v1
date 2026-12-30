import { describe, expect, it } from "vitest";

import { ValidationError } from "@/core/errors";

import { requireIdempotencyKey } from "./idempotency";

function requestWith(key?: string): Request {
  return new Request("http://localhost/", {
    method: "POST",
    headers: key === undefined ? {} : { "Idempotency-Key": key },
  });
}

describe("requireIdempotencyKey", () => {
  it("returns the trimmed key", () => {
    expect(requireIdempotencyKey(requestWith("  abc-1 "))).toBe("abc-1");
  });

  it("rejects a missing or blank key with 422", () => {
    expect(() => requireIdempotencyKey(requestWith())).toThrow(ValidationError);
    expect(() => requireIdempotencyKey(requestWith("   "))).toThrow(
      ValidationError,
    );
  });

  it("rejects an oversized key", () => {
    expect(() => requireIdempotencyKey(requestWith("k".repeat(256)))).toThrow(
      ValidationError,
    );
  });
});
