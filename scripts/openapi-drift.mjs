/**
 * Fail if committed openapi.yaml does not match Zod/TS registries.
 */
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const yamlPath = path.resolve("src/backend/openapi/openapi.yaml");

if (!existsSync(yamlPath)) {
  console.error("Missing openapi.yaml. Run: pnpm openapi:gen");
  process.exit(1);
}

const tempRoot = mkdtempSync(path.join(tmpdir(), "mario-openapi-drift-"));
const tempYaml = path.join(tempRoot, "openapi.yaml");

try {
  cpSync(yamlPath, tempYaml);

  const gen = spawnSync("pnpm", ["openapi:gen"], {
    stdio: "inherit",
    shell: process.platform === "win32",
  });
  if (gen.status !== 0) {
    process.exit(gen.status ?? 1);
  }

  const diff = spawnSync("diff", ["-u", tempYaml, yamlPath], {
    encoding: "utf8",
  });

  if (diff.status === 0) {
    console.log("openapi-drift: openapi.yaml matches Zod/TS registries.");
    process.exit(0);
  }

  if (diff.status === 1) {
    console.error("openapi-drift: openapi.yaml is out of date.\n");
    console.error(diff.stdout);
    console.error("Run `pnpm openapi:gen` and commit the result.");
    process.exit(1);
  }

  console.error(diff.stderr || "openapi-drift: diff failed");
  process.exit(diff.status ?? 1);
} finally {
  rmSync(tempRoot, { recursive: true, force: true });
}
