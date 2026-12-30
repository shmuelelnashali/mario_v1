import { spawnSync } from "node:child_process";
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

/** Hand-authored cube/SQL assets — sqlfluff applies here. */
const styleRoots = ["src/backend/sql"];
/**
 * Drizzle-kit output — style is owned by the generator.
 * Still run builtin safety checks (no interpolation / unsafe DROP).
 */
const safetyRoots = ["src/backend/sql", "src/backend/migrations"];

function isDirectory(dir) {
  try {
    return statSync(dir).isDirectory();
  } catch {
    return false;
  }
}

function collectSqlFiles(dir, acc = []) {
  if (!isDirectory(dir)) {
    return acc;
  }

  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry);
    const stats = statSync(full);
    if (stats.isDirectory()) {
      if (entry === "meta") {
        continue;
      }
      collectSqlFiles(full, acc);
    } else if (entry.endsWith(".sql")) {
      acc.push(full);
    }
  }

  return acc;
}

const safetyFiles = safetyRoots.flatMap((root) => collectSqlFiles(root));
const styleFiles = styleRoots.flatMap((root) => collectSqlFiles(root));

if (safetyFiles.length === 0 && styleFiles.length === 0) {
  console.log("sql-lint: no .sql files yet — OK.");
  process.exit(0);
}

const builtinFailures = [];
for (const file of safetyFiles) {
  const source = readFileSync(file, "utf8");
  if (source.includes("${")) {
    builtinFailures.push(
      `${file}: template interpolation is forbidden in checked-in SQL`,
    );
  }
  if (/DROP\s+TABLE\b/i.test(source) && !/IF\s+EXISTS/i.test(source)) {
    builtinFailures.push(`${file}: DROP TABLE requires IF EXISTS`);
  }
}

if (builtinFailures.length > 0) {
  console.error("sql-lint builtin checks failed:");
  for (const failure of builtinFailures) {
    console.error(` - ${failure}`);
  }
  process.exit(1);
}

if (styleFiles.length === 0) {
  console.log(
    `sql-lint: ${safetyFiles.length} migration/SQL file(s) passed builtin checks; no hand-authored sql/ to sqlfluff.`,
  );
  process.exit(0);
}

const sqlfluff = spawnSync(
  "sqlfluff",
  ["lint", ...styleFiles, "--config", ".sqlfluff"],
  { encoding: "utf8" },
);

if (sqlfluff.error && sqlfluff.error.code === "ENOENT") {
  console.warn(
    "sql-lint: sqlfluff not installed locally; builtin checks passed. CI installs sqlfluff.",
  );
  process.exit(0);
}

if (sqlfluff.status !== 0) {
  console.error(sqlfluff.stdout || sqlfluff.stderr);
  process.exit(sqlfluff.status ?? 1);
}

console.log(
  `sql-lint: ${safetyFiles.length} safety-checked, ${styleFiles.length} sqlfluff-linted.`,
);
