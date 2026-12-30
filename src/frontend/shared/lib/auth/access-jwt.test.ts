import { describe, expect, it } from "vitest";

import { isAccessJwtClearlyExpired } from "./access-jwt";

function jwtWithExp(expSeconds: number): string {
  const header = Buffer.from(
    JSON.stringify({ alg: "none", typ: "JWT" }),
  ).toString("base64url");
  const payload = Buffer.from(JSON.stringify({ exp: expSeconds })).toString(
    "base64url",
  );
  return `${header}.${payload}.sig`;
}

describe("isAccessJwtClearlyExpired", () => {
  it("treats malformed tokens as expired", () => {
    expect(isAccessJwtClearlyExpired("not-a-jwt")).toBe(true);
    expect(isAccessJwtClearlyExpired("a.b")).toBe(true);
  });

  it("detects past and future exp", () => {
    const now = 1_700_000_000_000;
    expect(isAccessJwtClearlyExpired(jwtWithExp(1_699_999_000), now)).toBe(
      true,
    );
    expect(isAccessJwtClearlyExpired(jwtWithExp(1_700_001_000), now)).toBe(
      false,
    );
  });

  it("treats a payload without numeric exp or with invalid base64 as expired", () => {
    const header = Buffer.from("{}").toString("base64url");
    const noExp = Buffer.from(JSON.stringify({ sub: "u" })).toString(
      "base64url",
    );
    expect(isAccessJwtClearlyExpired(`${header}.${noExp}.sig`)).toBe(true);
    expect(isAccessJwtClearlyExpired(`${header}.@@@.sig`)).toBe(true);
    expect(isAccessJwtClearlyExpired(`${header}..sig`)).toBe(true);
  });

  it("decodes payloads whose base64url needs padding and url-safe chars", () => {
    const payload = Buffer.from(
      JSON.stringify({ exp: 1_700_001_000, name: "יוסף??>>" }),
    ).toString("base64url");
    expect(payload.length % 4).not.toBe(0);
    expect(isAccessJwtClearlyExpired(`h.${payload}.s`, 1_700_000_000_000)).toBe(
      false,
    );
  });
});
