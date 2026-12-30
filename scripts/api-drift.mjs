import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, cpSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const generatedDir = path.resolve("src/frontend/shared/api/generated");

if (!existsSync(generatedDir)) {
  console.error("Missing generated API client. Run: pnpm gen-api");
  process.exit(1);
}

const tempRoot = mkdtempSync(path.join(tmpdir(), "mario-api-drift-"));
const tempGenerated = path.join(tempRoot, "generated");

try {
  cpSync(generatedDir, tempGenerated, { recursive: true });

  const gen = spawnSync("pnpm", ["gen-api"], {
    stdio: "inherit",
    shell: process.platform === "win32",
  });
  if (gen.status !== 0) {
    process.exit(gen.status ?? 1);
  }

  const diff = spawnSync("diff", ["-ru", tempGenerated, generatedDir], {
    encoding: "utf8",
  });

  if (diff.status === 0) {
    console.log("api-drift: generated client matches OpenAPI.");
    process.exit(0);
  }

  if (diff.status === 1) {
    console.error("api-drift: generated client is out of date.\n");
    console.error(diff.stdout);
    console.error(
      "Run `pnpm gen-api` (regenerates openapi.yaml + generated/) and commit the result.",
    );
    process.exit(1);
  }

  console.error(diff.stderr || "api-drift: diff failed");
  process.exit(diff.status ?? 1);
} finally {
  rmSync(tempRoot, { recursive: true, force: true });
}
