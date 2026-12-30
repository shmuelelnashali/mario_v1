import { describe, expect, it } from "vitest";

import { resolveClientIp } from "./client-ip";

describe("resolveClientIp", () => {
  it("ignores leftmost X-Forwarded-For spoof when hops=1", () => {
    const headers = new Headers({
      "x-forwarded-for": "1.1.1.1, 203.0.113.10",
    });
    expect(resolveClientIp(headers, 1)).toBe("203.0.113.10");
  });

  it("uses the correct hop when multiple proxies append", () => {
    const headers = new Headers({
      "x-forwarded-for": "spoof, 198.51.100.1, 203.0.113.10",
    });
    expect(resolveClientIp(headers, 1)).toBe("203.0.113.10");
    expect(resolveClientIp(headers, 2)).toBe("198.51.100.1");
  });

  it("ignores proxy headers when trustedProxyHops is 0", () => {
    const headers = new Headers({
      "x-forwarded-for": "1.1.1.1",
      "x-real-ip": "9.9.9.9",
    });
    expect(resolveClientIp(headers, 0)).toBeNull();
  });

  it("falls back to X-Real-IP when XFF is absent", () => {
    const headers = new Headers({ "x-real-ip": "203.0.113.50" });
    expect(resolveClientIp(headers, 1)).toBe("203.0.113.50");
  });
});
