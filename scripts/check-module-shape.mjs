import { existsSync, readdirSync, statSync } from "node:fs";
import path from "node:path";

/**
 * Enforces the module root convention (docs/backend/architecture.md §19.3):
 * only public.ts, errors.ts, README.md, tests/ and one entry per layer — a file
 * or a folder with index.ts, never both. Pure logic and parsers live under service/.
 *
 * Usage: node scripts/check-module-shape.mjs [modulesDir]
 */
const modulesDir = process.argv[2] ?? "src/backend/modules";
const LAYERS = ["router", "schemas", "service", "repository"];
const ROOT_FILES = new Set(["public.ts", "errors.ts", "README.md"]);
const failures = [];

function isDir(p) {
  return statSync(p).isDirectory();
}

for (const name of readdirSync(modulesDir).sort()) {
  const moduleDir = path.join(modulesDir, name);
  if (!isDir(moduleDir)) continue;
  const entries = readdirSync(moduleDir);
  const fail = (message) => failures.push(`${moduleDir}: ${message}`);

  for (const entry of entries) {
    if (entry.startsWith(".")) continue; // OS files such as .DS_Store
    const allowedLayer = LAYERS.some(
      (layer) => entry === `${layer}.ts` || entry === layer,
    );
    if (!allowedLayer && !ROOT_FILES.has(entry) && entry !== "tests") {
      fail(
        `"${entry}" is not allowed at the module root — move it under service/ (or another layer)`,
      );
    }
  }

  for (const layer of LAYERS) {
    const hasFile = entries.includes(`${layer}.ts`);
    const hasDir = entries.includes(layer);
    if (hasFile && hasDir) {
      fail(`both ${layer}.ts and ${layer}/ exist — keep one`);
    }
    if (hasDir) {
      if (!isDir(path.join(moduleDir, layer))) {
        fail(`${layer} must be a folder or ${layer}.ts`);
      } else if (!existsSync(path.join(moduleDir, layer, "index.ts"))) {
        fail(`${layer}/ needs an index.ts`);
      }
    }
  }

  const hasService =
    entries.includes("service.ts") || entries.includes("service");
  if (hasService && !entries.includes("tests")) {
    fail("has a service but no tests/");
  }
}

if (failures.length > 0) {
  console.error("Module shape violations:");
  for (const failure of failures) console.error(` - ${failure}`);
  process.exit(1);
}
