import { readFile } from "node:fs/promises";
import path from "node:path";

export async function GET(): Promise<Response> {
  const specPath = path.join(process.cwd(), "src/backend/openapi/openapi.yaml");
  const body = await readFile(specPath, "utf8");
  return new Response(body, {
    headers: {
      "content-type": "application/yaml; charset=utf-8",
      "cache-control": "no-store",
    },
  });
}
