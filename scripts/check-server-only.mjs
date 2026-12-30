import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

import ts from "typescript";

const roots = ["src/backend/core", "src/backend/modules"];
const required = 'import "server-only"';
const failures = [];
const schemasImportFailures = [];

/** CLI / drizzle-kit / proxy helpers that must stay importable without server-only. */
const SERVER_ONLY_EXEMPT_SUFFIXES = [
  `${path.sep}create-manage-client.ts`,
  `${path.sep}create-system-id.ts`,
  `${path.sep}argon2-params.ts`,
  // Cookie name constants — used by Next proxy + OpenAPI alignment (no secrets).
  `${path.sep}cookie-names.ts`,
];

/**
 * OpenAPI codegen surface: `modules/<name>/schemas.ts` or
 * `modules/<name>/schemas/**` — never under core/, never deeper nesting.
 * Test files under schemas/ are not part of the codegen surface.
 */
const MODULE_SCHEMAS_FILE = /[/\\]modules[/\\][^/\\]+[/\\]schemas\.ts$/;
const MODULE_SCHEMAS_NESTED_FILE =
  /[/\\]modules[/\\][^/\\]+[/\\]schemas[/\\].+\.ts$/;

const SCHEMAS_ALLOWED_ABSOLUTE = new Set(["zod"]);

function isTestFile(full) {
  return full.endsWith(".test.ts") || full.endsWith(".spec.ts");
}

function isModuleSchemasFile(full) {
  if (isTestFile(full)) {
    return false;
  }
  return (
    MODULE_SCHEMAS_FILE.test(full) || MODULE_SCHEMAS_NESTED_FILE.test(full)
  );
}

function isAllowedSchemasImport(file, spec) {
  if (SCHEMAS_ALLOWED_ABSOLUTE.has(spec)) {
    return true;
  }
  if (!spec.startsWith("./") && !spec.startsWith("../")) {
    return false;
  }
  // Judge where the specifier lands, not how it is spelled (`./../x` escapes too).
  const [, moduleName] = /[/\\]modules[/\\]([^/\\]+)[/\\]/.exec(`/${file}`);
  const schemasDir = path.resolve("src/backend/modules", moduleName, "schemas");
  const target = path.resolve(path.dirname(file), spec);
  return target === schemasDir || target.startsWith(`${schemasDir}${path.sep}`);
}

function isServerOnlyExempt(full) {
  if (isModuleSchemasFile(full)) {
    return true;
  }
  return SERVER_ONLY_EXEMPT_SUFFIXES.some((suffix) => full.endsWith(suffix));
}

function isCheckedBackendSource(full) {
  if (!full.endsWith(".ts") || isTestFile(full)) {
    return false;
  }
  // Pure Drizzle table defs — imported by drizzle-kit outside Next.
  if (full.includes(`${path.sep}db${path.sep}schema${path.sep}`)) {
    return false;
  }
  return !isServerOnlyExempt(full);
}

function walk(dir, acc = []) {
  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry);
    const stats = statSync(full);
    if (stats.isDirectory()) {
      walk(full, acc);
      continue;
    }
    if (isCheckedBackendSource(full)) {
      acc.push(full);
    }
  }
  return acc;
}

function collectMatchingFiles(dir, predicate, acc = []) {
  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry);
    const stats = statSync(full);
    if (stats.isDirectory()) {
      collectMatchingFiles(full, predicate, acc);
      continue;
    }
    if (predicate(full)) {
      acc.push(full);
    }
  }
  return acc;
}

/** The module specifier a node loads, in any syntax that can load one. */
function moduleSpecifierOf(node) {
  if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) {
    return node.moduleSpecifier;
  }
  if (ts.isExternalModuleReference(node)) {
    return node.expression;
  }
  if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument)) {
    return node.argument.literal;
  }
  const isLoaderCall =
    ts.isCallExpression(node) &&
    (node.expression.kind === ts.SyntaxKind.ImportKeyword ||
      (ts.isIdentifier(node.expression) && node.expression.text === "require"));
  return isLoaderCall ? node.arguments[0] : undefined;
}

function extractImportSpecifiers(file, source) {
  const specs = [];
  function visit(node) {
    const specifier = moduleSpecifierOf(node);
    if (specifier) {
      // A non-literal specifier cannot be judged, so it is reported as written.
      specs.push(
        ts.isStringLiteralLike(specifier)
          ? specifier.text
          : specifier.getText(),
      );
    }
    ts.forEachChild(node, visit);
  }
  visit(ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true));
  return specs;
}

function assertSchemasImports(file) {
  const source = readFileSync(file, "utf8");
  for (const spec of extractImportSpecifiers(file, source)) {
    if (!isAllowedSchemasImport(file, spec)) {
      schemasImportFailures.push(`${file}: forbidden import "${spec}"`);
    }
  }
}

for (const root of roots) {
  for (const file of walk(root)) {
    const source = readFileSync(file, "utf8");
    if (
      !source.includes(required) &&
      !source.includes("import 'server-only'")
    ) {
      failures.push(file);
    }
  }
}

for (const file of collectMatchingFiles(
  "src/backend/modules",
  isModuleSchemasFile,
)) {
  assertSchemasImports(file);
}

if (failures.length > 0) {
  console.error('Missing import "server-only" in:');
  for (const file of failures) {
    console.error(` - ${file}`);
  }
}

if (schemasImportFailures.length > 0) {
  console.error(
    'schemas may only import from "zod" and sibling schema files under schemas/:',
  );
  for (const failure of schemasImportFailures) {
    console.error(` - ${failure}`);
  }
}

if (failures.length > 0 || schemasImportFailures.length > 0) {
  process.exit(1);
}

console.log(
  "server-only: core/modules marked; modules/*/schemas.ts and schemas/** surfaces OK.",
);
