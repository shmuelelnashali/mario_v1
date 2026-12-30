import { readFile } from "node:fs/promises";
import type { IncomingMessage, ServerResponse } from "node:http";
import path from "node:path";

import { isAuthorized } from "./auth";
import { describeFile, featurePrefix } from "./describe";
import { HttpError } from "./http-error";
import {
  buildLayerIndex,
  readLayerLines,
  type LayerIndex,
} from "./layer-index";
import { parseQuery, selectPairs } from "./query";
import {
  MOCK_CATALOG_FILE,
  type MockCatalog,
  type MockCredentials,
  type MockLayerEntry,
} from "./types";

const MAX_BODY_BYTES = 64 * 1024;

type MockFileApiOptions = {
  dataDir: string;
  credentials: MockCredentials;
};

type RequestHandler = (
  request: IncomingMessage,
  response: ServerResponse,
) => Promise<void>;

function sendJson(response: ServerResponse, status: number, body: string) {
  response.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "content-length": Buffer.byteLength(body),
  });
  response.end(body);
}

async function readJsonBody(
  request: IncomingMessage,
): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of request) {
    const buffer = chunk as Buffer;
    size += buffer.length;
    if (size > MAX_BODY_BYTES) {
      throw new HttpError(413, "body_too_large");
    }
    chunks.push(buffer);
  }
  const text = Buffer.concat(chunks).toString("utf8").trim();
  if (!text) {
    return {};
  }
  try {
    const parsed: unknown = JSON.parse(text);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    // Falls through to the bad_request below.
  }
  throw new HttpError(400, "bad_request");
}

export function createMockFileApiHandler(
  options: MockFileApiOptions,
): RequestHandler {
  let catalog: Promise<MockCatalog> | null = null;
  const indexes = new Map<string, Promise<LayerIndex>>();

  function loadCatalog(): Promise<MockCatalog> {
    catalog ??= readFile(
      path.join(options.dataDir, MOCK_CATALOG_FILE),
      "utf8",
    ).then((text) => JSON.parse(text) as MockCatalog);
    return catalog;
  }

  function layerIndex(fileId: string, layer: MockLayerEntry) {
    const key = `${fileId}/${layer.name}`;
    let index = indexes.get(key);
    if (!index) {
      index = buildLayerIndex(path.join(options.dataDir, layer.data_file));
      indexes.set(key, index);
    }
    return index;
  }

  async function matchingPairs(body: Record<string, unknown>) {
    const query = parseQuery(body);
    return { query, pairs: selectPairs(await loadCatalog(), query) };
  }

  async function getFiles(body: Record<string, unknown>): Promise<string> {
    const { query, pairs } = await matchingPairs(body);
    const files = [...new Set(pairs.map((pair) => pair.file))].map((file) =>
      describeFile(
        file,
        pairs.filter((pair) => pair.file === file).map((pair) => pair.layer),
      ),
    );
    if (!query.fetchPaging) {
      return JSON.stringify({ results: files });
    }
    const start = (query.page - 1) * query.size;
    const results = files.slice(start, start + query.size);
    const hasMoreResults = start + query.size < files.length;
    return JSON.stringify({
      results,
      hasMoreResults,
      nextPage: hasMoreResults ? query.page + 1 : null,
    });
  }

  async function countEntities(body: Record<string, unknown>) {
    const { pairs } = await matchingPairs(body);
    const count = pairs.reduce((sum, pair) => sum + pair.layer.entity_count, 0);
    return JSON.stringify({ count });
  }

  /** One page of features, continuing across the matching layers. */
  async function features(body: Record<string, unknown>) {
    const { query, pairs } = await matchingPairs(body);
    const total = pairs.reduce((sum, pair) => sum + pair.layer.entity_count, 0);
    const start = (query.page - 1) * query.size;
    let skip = start;
    let need = query.size;
    const rows: string[] = [];
    for (const { file, layer } of pairs) {
      if (need === 0) {
        break;
      }
      if (skip >= layer.entity_count) {
        skip -= layer.entity_count;
        continue;
      }
      const take = Math.min(layer.entity_count - skip, need);
      const index = await layerIndex(file.file_id, layer);
      const prefix = featurePrefix(file, layer);
      for (const line of await readLayerLines(index, skip, take)) {
        rows.push(`{${prefix},${line.slice(1)}`);
      }
      need -= take;
      skip = 0;
    }
    const hasMoreResults = start + query.size < total;
    const nextPage = hasMoreResults ? query.page + 1 : null;
    return `{"results":[${rows.join(",")}],"hasMoreResults":${hasMoreResults},"nextPage":${nextPage}}`;
  }

  async function route(pathname: string, request: IncomingMessage) {
    switch (pathname) {
      case "/getFiles":
        return getFiles(await readJsonBody(request));
      case "/countEntities":
        return countEntities(await readJsonBody(request));
      case "/features":
        return features(await readJsonBody(request));
      default:
        throw new HttpError(404, "not_found");
    }
  }

  return async (request, response) => {
    const url = new URL(request.url ?? "/", "http://localhost");
    try {
      if (request.method !== "POST") {
        throw new HttpError(405, "method_not_allowed");
      }
      if (!isAuthorized(request.headers, options.credentials)) {
        throw new HttpError(401, "unauthorized");
      }
      sendJson(response, 200, await route(url.pathname, request));
    } catch (error) {
      if (error instanceof HttpError) {
        sendJson(response, error.status, JSON.stringify({ error: error.code }));
        return;
      }
      console.error(error);
      sendJson(response, 500, JSON.stringify({ error: "internal_error" }));
    }
  };
}
