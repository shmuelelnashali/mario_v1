import { describe, expect, it } from "vitest";

import { loginHref } from "./login-href";

describe("loginHref", () => {
  it("omits next for home", () => {
    expect(loginHref("/")).toBe("/login");
    expect(loginHref(null)).toBe("/login");
  });

  it("encodes a safe next path", () => {
    expect(loginHref("/docs/api")).toBe(
      `/login?next=${encodeURIComponent("/docs/api")}`,
    );
  });

  it("rejects open redirects", () => {
    expect(loginHref("https://evil.example")).toBe("/login");
  });
});
