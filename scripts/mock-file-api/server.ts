/**
 * Standalone file-service API for local development: files grouped by item,
 * each with layers (`/getFiles`), a feature count for any filter
 * (`/countEntities`) and the features themselves as flat JSON rows in
 * `page` / `size` pages (`/features`). Every endpoint takes a POST with a JSON
 * payload of `fetchPaging`, `size`, `page` and `<field>: { match: [...] }`.
 *
 * Usage: pnpm mock-file-api [--port 4010] [--data mock-file-data]
 * Requires MOCK_FILE_API_USERNAME and MOCK_FILE_API_AUTHORIZATION; every
 * request must send them back as the `username` and `Authorization` headers.
 * Seed the data first with `pnpm mock-file-seed`.
 */

import { existsSync } from "node:fs";
import { createServer } from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { loadMockCredentials } from "./auth";
import { createMockFileApiHandler } from "./handler";
import { MOCK_CATALOG_FILE } from "./types";

const root = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
  "..",
);

function argValue(name: string, fallback: string): string {
  const index = process.argv.indexOf(`--${name}`);
  return index >= 0 ? (process.argv[index + 1] ?? fallback) : fallback;
}

const port = Number(argValue("port", process.env.MOCK_FILE_API_PORT ?? "4010"));
const dataDir = path.resolve(root, argValue("data", "mock-file-data"));

const credentials = loadMockCredentials(process.env);
if (!credentials) {
  console.error(
    "MOCK_FILE_API_USERNAME and MOCK_FILE_API_AUTHORIZATION must both be set.",
  );
  process.exit(1);
}
if (!existsSync(path.join(dataDir, MOCK_CATALOG_FILE))) {
  console.error(
    `No ${MOCK_CATALOG_FILE} in ${dataDir}. Run pnpm mock-file-seed first.`,
  );
  process.exit(1);
}

const handler = createMockFileApiHandler({ dataDir, credentials });
createServer((request, response) => {
  void handler(request, response);
}).listen(port, () => {
  console.log(`Mock file API on http://localhost:${port} (data: ${dataDir})`);
});
