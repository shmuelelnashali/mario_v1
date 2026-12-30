import "server-only";

import { createHash, randomBytes } from "node:crypto";

const OPAQUE_BYTES = 32;

/** Cryptographically random opaque token (e.g. refresh). Store only the hash. */
export function createOpaqueToken(): string {
  return randomBytes(OPAQUE_BYTES).toString("base64url");
}

export function hashOpaqueToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}
