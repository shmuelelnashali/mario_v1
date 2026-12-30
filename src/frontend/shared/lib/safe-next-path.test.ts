import { describe, expect, it } from "vitest";

import { resolveSafeNextUrl, safeNextPath } from "./safe-next-path";

describe("safeNextPath", () => {
  it("allows relative paths with query and hash", () => {
    expect(safeNextPath("/docs/api?x=1#top")).toBe("/docs/api?x=1#top");
    expect(safeNextPath("/docs?email=a@b.com")).toBe("/docs?email=a@b.com");
  });

  it("rejects open redirects", () => {
    expect(safeNextPath("https://evil.example/")).toBe("/");
    expect(safeNextPath("//evil.example")).toBe("/");
    expect(safeNextPath("/\\evil")).toBe("/");
    expect(safeNextPath("https://mario.invalid@evil.example")).toBe("/");
    expect(safeNextPath("/.//evil.example")).toBe("/");
    expect(safeNextPath("/foo/..//evil.example")).toBe("/");
    expect(safeNextPath("/%2e%2e//evil.example")).toBe("/");
    expect(safeNextPath("/%2e//evil.example")).toBe("/");
  });

  it("rejects login destinations that would loop", () => {
    expect(safeNextPath("/login")).toBe("/");
    expect(safeNextPath("/login?next=/")).toBe("/");
    expect(safeNextPath("/login/more")).toBe("/");
  });

  it("falls back for empty values", () => {
    expect(safeNextPath(null)).toBe("/");
    expect(safeNextPath(undefined, "/home")).toBe("/home");
  });
});

describe("resolveSafeNextUrl", () => {
  it("keeps same-origin destinations", () => {
    const url = resolveSafeNextUrl(
      "/docs/api",
      "https://app.example/login?next=%2Fdocs%2Fapi",
    );
    expect(url.href).toBe("https://app.example/docs/api");
  });

  it("refuses cross-origin results even if a path slips through", () => {
    const url = resolveSafeNextUrl(
      "//evil.example",
      "https://app.example/login",
    );
    expect(url.href).toBe("https://app.example/");
  });
});
