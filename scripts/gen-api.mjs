import { spawnSync } from "node:child_process";
import { mkdirSync } from "node:fs";

mkdirSync("src/frontend/shared/api/generated", { recursive: true });

const result = spawnSync(
  "pnpm",
  ["exec", "openapi-ts", "-f", "openapi-ts.config.ts"],
  { stdio: "inherit", shell: process.platform === "win32" },
);

process.exit(result.status ?? 1);
