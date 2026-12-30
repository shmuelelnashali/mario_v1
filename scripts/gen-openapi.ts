/**
 * Generate src/backend/openapi/openapi.yaml from Zod schemas + path registries.
 * Do not edit the YAML by hand — change module schemas and openapi/paths.
 *
 * extendZodWithOpenApi MUST run before any Zod schemas are constructed.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { extendZodWithOpenApi } from "@asteasolutions/zod-to-openapi";
import { z } from "zod";
import { stringify } from "yaml";

extendZodWithOpenApi(z);

async function main() {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const outPath = path.join(root, "src/backend/openapi/openapi.yaml");

  const { buildOpenApiDocument } = await import(
    pathToFileURL(path.join(root, "src/backend/openapi/document.ts")).href
  );

  const document = buildOpenApiDocument();
  const yaml = stringify(document, {
    lineWidth: 100,
    defaultKeyType: "PLAIN",
  });

  const banner = [
    "# GENERATED FILE — do not edit by hand.",
    "# Source: module schemas + src/backend/openapi/",
    "# Regenerate: pnpm openapi:gen",
    "",
  ].join("\n");

  mkdirSync(path.dirname(outPath), { recursive: true });
  writeFileSync(outPath, `${banner}${yaml}`, "utf8");
  console.log(`openapi: wrote ${path.relative(root, outPath)}`);
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
