import "server-only";

import { verify } from "@node-rs/argon2";

import { hashWithArgon2 } from "./argon2-params";

export async function hashPassword(plain: string): Promise<string> {
  return hashWithArgon2(plain);
}

export async function verifyPassword(
  plain: string,
  passwordHash: string,
): Promise<boolean> {
  return verify(passwordHash, plain);
}
