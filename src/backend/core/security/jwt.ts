import "server-only";

import { SignJWT, jwtVerify } from "jose";

export type AccessTokenClaims = {
  sub: string;
  tokenVersion: number;
};

const DEFAULT_ACCESS_TTL_SECONDS = 15 * 60;

function secretKey(secret: string): Uint8Array {
  return new TextEncoder().encode(secret);
}

export async function issueAccessToken(
  claims: AccessTokenClaims,
  secret: string,
  ttlSeconds: number = DEFAULT_ACCESS_TTL_SECONDS,
): Promise<string> {
  return new SignJWT({ token_version: claims.tokenVersion })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(claims.sub)
    .setIssuedAt()
    .setExpirationTime(`${ttlSeconds}s`)
    .sign(secretKey(secret));
}

export async function verifyAccessToken(
  token: string,
  secret: string,
): Promise<AccessTokenClaims> {
  const { payload } = await jwtVerify(token, secretKey(secret), {
    algorithms: ["HS256"],
  });

  const sub = payload.sub;
  const tokenVersion = payload.token_version;

  if (typeof sub !== "string" || sub.length === 0) {
    throw new Error("Access token missing subject");
  }
  if (typeof tokenVersion !== "number" || !Number.isInteger(tokenVersion)) {
    throw new Error("Access token missing token_version");
  }

  return { sub, tokenVersion };
}
