import { describe, expect, it } from "vitest";

import { applySetCookieToRequestCookieHeader } from "./auth-cookie-header";

describe("applySetCookieToRequestCookieHeader", () => {
  it("merges rotated auth cookies into the request jar", () => {
    const next = applySetCookieToRequestCookieHeader("mario_refresh=old", [
      "mario_access=access; Path=/; HttpOnly; Secure; SameSite=Strict",
      "mario_refresh=new; Path=/; HttpOnly; Secure; SameSite=Strict",
    ]);
    expect(next).toContain("mario_access=access");
    expect(next).toContain("mario_refresh=new");
    expect(next).not.toContain("mario_refresh=old");
  });

  it("removes cleared cookies", () => {
    const next = applySetCookieToRequestCookieHeader(
      "mario_access=x; mario_refresh=y",
      ["mario_access=; Path=/; Max-Age=0"],
    );
    expect(next).toBe("mario_refresh=y");
  });
});
