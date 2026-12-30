import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/core/config", () => ({
  loadConfig: vi.fn(() => ({ trustedProxyHops: 1 })),
}));

import { loadConfig } from "@/core/config";
import {
  clientIpRateLimitKey,
  emailRateLimitKey,
} from "../../service/rate-limit-key";

describe("emailRateLimitKey", () => {
  it("normalizes email and returns a stable hash key", () => {
    const a = emailRateLimitKey("  Admin@Example.COM ");
    const b = emailRateLimitKey("admin@example.com");
    expect(a).toBe(b);
    expect(a.startsWith("email:")).toBe(true);
    expect(a).not.toContain("@");
  });
});

describe("clientIpRateLimitKey", () => {
  afterEach(() => {
    vi.mocked(loadConfig).mockReturnValue({ trustedProxyHops: 1 } as never);
  });

  it("ignores spoofed leftmost X-Forwarded-For", () => {
    const request = new Request("http://localhost/api/auth/login", {
      headers: { "x-forwarded-for": "1.1.1.1, 203.0.113.10" },
    });
    expect(clientIpRateLimitKey(request)).toBe("ip:203.0.113.10");
  });

  it("returns unidentified when hops are 0", () => {
    vi.mocked(loadConfig).mockReturnValue({ trustedProxyHops: 0 } as never);
    const request = new Request("http://localhost/api/auth/login", {
      headers: { "x-forwarded-for": "1.1.1.1" },
    });
    expect(clientIpRateLimitKey(request)).toBe("ip:unidentified");
  });
});
