/**
 * Tests of the publish worker against a real Oracle. Not part of CI, which has
 * no Oracle; refuses to report success without one.
 *
 * Needs both Postgres DSNs, migrated, and a scratch Oracle the tests may write
 * to (they install a stand-in for the SDE schema): ORACLE_DATABASE_URL and
 * ORACLE_TEST_SYSTEM_PASSWORD. Never point it at a real geodatabase.
 */
import { spawnSync } from "node:child_process";

const required = [
  "MANAGE_DATABASE_URL",
  "WORK_DATABASE_URL",
  "AUTH_JWT_SECRET",
  "ORACLE_DATABASE_URL",
  "ORACLE_TEST_SYSTEM_PASSWORD",
];
const missing = required.filter((name) => !process.env[name]?.trim());
if (missing.length > 0) {
  console.error(`test-oracle: missing env: ${missing.join(", ")}`);
  process.exit(1);
}

const result = spawnSync(
  "pnpm",
  ["exec", "vitest", "run", "--project", "oracle"],
  { stdio: "inherit", shell: process.platform === "win32" },
);
process.exit(result.status === null ? 1 : result.status);
