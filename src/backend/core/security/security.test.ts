import { describe, expect, it } from "vitest";

import {
  ACCESS_COOKIE,
  REFRESH_COOKIE,
  authCookieOptions,
  createOpaqueToken,
  hashOpaqueToken,
  hashPassword,
  issueAccessToken,
  readCookie,
  serializeAuthCookie,
  serializeClearAuthCookie,
  verifyAccessToken,
  verifyPassword,
} from "./index";

const SECRET = "test-jwt-secret-at-least-32-chars!!";

describe("passwords", () => {
  it("hashes and verifies Argon2id passwords", async () => {
    const passwordHash = await hashPassword("correct horse battery");
    await expect(
      verifyPassword("correct horse battery", passwordHash),
    ).resolves.toBe(true);
    await expect(verifyPassword("wrong", passwordHash)).resolves.toBe(false);
  });
});

describe("jwt", () => {
  it("issues and verifies access tokens with token_version", async () => {
    const token = await issueAccessToken(
      { sub: "user-1", tokenVersion: 3 },
      SECRET,
    );
    await expect(verifyAccessToken(token, SECRET)).resolves.toEqual({
      sub: "user-1",
      tokenVersion: 3,
    });
  });

  it("rejects tokens signed with a different secret", async () => {
    const token = await issueAccessToken(
      { sub: "user-1", tokenVersion: 1 },
      SECRET,
    );
    await expect(
      verifyAccessToken(token, "other-secret-other-secret-xxxx"),
    ).rejects.toThrow();
  });

  it("rejects tokens without subject or token_version", async () => {
    const { SignJWT } = await import("jose");
    const key = new TextEncoder().encode(SECRET);

    const missingSub = await new SignJWT({ token_version: 1 })
      .setProtectedHeader({ alg: "HS256" })
      .setExpirationTime("15m")
      .sign(key);
    await expect(verifyAccessToken(missingSub, SECRET)).rejects.toThrow(
      /subject/,
    );

    const missingVersion = await new SignJWT({})
      .setProtectedHeader({ alg: "HS256" })
      .setSubject("user-1")
      .setExpirationTime("15m")
      .sign(key);
    await expect(verifyAccessToken(missingVersion, SECRET)).rejects.toThrow(
      /token_version/,
    );
  });
});

describe("opaque tokens", () => {
  it("hashes stably", () => {
    const token = createOpaqueToken();
    expect(token.length).toBeGreaterThan(20);
    expect(hashOpaqueToken(token)).toBe(hashOpaqueToken(token));
    expect(hashOpaqueToken(token)).not.toBe(
      hashOpaqueToken(createOpaqueToken()),
    );
  });
});

describe("cookies", () => {
  it("uses strict cookie flags including Secure", () => {
    expect(ACCESS_COOKIE).toBe("mario_access");
    expect(REFRESH_COOKIE).toBe("mario_refresh");
    expect(authCookieOptions()).toEqual({
      httpOnly: true,
      secure: true,
      sameSite: "strict",
      path: "/",
    });
    expect(authCookieOptions(900).maxAge).toBe(900);
  });

  it("reads and serializes auth cookies", () => {
    expect(
      readCookie("mario_access=abc; mario_refresh=xyz", ACCESS_COOKIE),
    ).toBe("abc");
    expect(
      serializeAuthCookie(ACCESS_COOKIE, "tok", authCookieOptions(60)),
    ).toContain("HttpOnly");
    expect(serializeClearAuthCookie(REFRESH_COOKIE)).toContain("Max-Age=0");
  });

  it("does not throw on malformed percent-encoding in cookies", () => {
    expect(readCookie("mario_access=%E0%A4%A", ACCESS_COOKIE)).toBe("%E0%A4%A");
  });
});
