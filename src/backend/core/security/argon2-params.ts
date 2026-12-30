/**
 * Shared Argon2id parameters for app + CLI seed.
 * Kept free of `server-only` so `scripts/seed-admin.ts` can import it.
 */
import { hash } from "@node-rs/argon2";

const ARGON2_OPTIONS = {
  memoryCost: 19_456,
  timeCost: 2,
  parallelism: 1,
} as const;

export async function hashWithArgon2(plain: string): Promise<string> {
  return hash(plain, ARGON2_OPTIONS);
}
