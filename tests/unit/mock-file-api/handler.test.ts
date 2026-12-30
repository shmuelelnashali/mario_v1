import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { createMockFileApiHandler } from "../../../scripts/mock-file-api/handler";
import type {
  MockCatalog,
  MockLayerEntry,
} from "../../../scripts/mock-file-api/types";

const CREDENTIALS = { username: "tester", authorization: "secret-value" };
const AUTH_HEADERS = {
  username: CREDENTIALS.username,
  Authorization: CREDENTIALS.authorization,
};

let dataDir = "";
let server: Server;
let baseUrl = "";

type Row = Record<string, unknown>;
type FeaturesBody = {
  results: Row[];
  hasMoreResults: boolean;
  nextPage: number | null;
};

function line(index: number) {
  return JSON.stringify({
    geometry: `POINT (34.${index} 32.${index})`,
    feature_id: `f-${index}`,
    feature_attributes: JSON.stringify([{ key: "name", value: `n${index}` }]),
  });
}

function writeLayer(relative: string, count: number) {
  const target = path.join(dataDir, relative);
  mkdirSync(path.dirname(target), { recursive: true });
  const lines = Array.from({ length: count }, (_, index) => line(index));
  writeFileSync(target, `${lines.join("\n")}\n`);
}

function layer(name: string, count: number, file: string): MockLayerEntry {
  return {
    name,
    fields: [{ alias: "Name", key: "name" }],
    spatialReference: {
      epsg: 4326,
      wkt: "W",
      isGuessed: false,
      name: "WGS 84",
    },
    geometryType: name === "roads" ? "Polyline" : "Point",
    entity_count: count,
    data_file: `${file}/${name}.ndjson`,
  };
}

function post(
  route: string,
  body: unknown,
  headers: Record<string, string> = AUTH_HEADERS,
) {
  return fetch(`${baseUrl}${route}`, {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify(body),
  });
}

function query(fields: Record<string, unknown> = {}) {
  return { fetchPaging: true, size: 10_000, ...fields };
}

function match(...values: string[]) {
  return { match: values };
}

beforeAll(async () => {
  dataDir = mkdtempSync(path.join(tmpdir(), "mock-file-api-"));
  writeLayer("a/poles.ndjson", 12);
  writeLayer("a/roads.ndjson", 3);
  writeLayer("b/poles.ndjson", 1);
  const common = {
    file_path: "/data",
    file_md5: "md5",
    extension: "gdb",
    create_date: "2026-01-01T00:00:00Z",
    last_modified_date: "2026-01-02T00:00:00Z",
  };
  const catalog: MockCatalog = {
    files: [
      {
        ...common,
        file_id: "a",
        item_id: "ITEM-1",
        file_name: "a.gdb",
        record_collection_time: "2026-03-01T00:00:00Z",
        layers: [layer("poles", 12, "a"), layer("roads", 3, "a")],
      },
      {
        ...common,
        file_id: "b",
        item_id: "ITEM-1",
        file_name: "b.gdb",
        record_collection_time: "2026-06-01T00:00:00Z",
        layers: [layer("poles", 1, "b")],
      },
    ],
  };
  writeFileSync(path.join(dataDir, "catalog.json"), JSON.stringify(catalog));

  const handler = createMockFileApiHandler({
    dataDir,
    credentials: CREDENTIALS,
  });
  server = createServer((request, response) => {
    void handler(request, response);
  });
  await new Promise<void>((resolve) => server.listen(0, resolve));
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
  rmSync(dataDir, { recursive: true, force: true });
});

describe("/getFiles", () => {
  it("lists the files of an item with their layers and metadata", async () => {
    const response = await post(
      "/getFiles",
      query({ fetchPaging: false, item_id: match("ITEM-1") }),
    );
    expect(response.status).toBe(200);
    const body = (await response.json()) as { results: Row[] };
    expect(body.results.map((file) => file.file_id)).toEqual(["a", "b"]);
    expect(body.results[0]).toMatchObject({
      item_id: "ITEM-1",
      file_name: "a.gdb",
      file_md5: "md5",
      extension: "gdb",
      record_collection_time: "2026-03-01T00:00:00Z",
      file_feturecount: 15,
      layer_name: ["poles", "roads"],
      layer_fields: ["name"],
      geometry_type: ["Point", "Polyline"],
      spatial_reference_name: ["WGS 84"],
      layer: [
        {
          name: "poles",
          fields: [{ alias: "Name", key: "name" }],
          spatialReference: { epsg: 4326, name: "WGS 84" },
          geometryType: "Point",
        },
        { name: "roads" },
      ],
    });
    expect(body.results[0]).not.toHaveProperty("layers");
    expect(JSON.stringify(body)).not.toContain("ndjson");
  });

  it("filters by file id and by the collection time range", async () => {
    const byFile = (await (
      await post("/getFiles", query({ file_id: match("b") }))
    ).json()) as { results: Row[] };
    expect(byFile.results.map((file) => file.file_id)).toEqual(["b"]);

    const byTime = (await (
      await post(
        "/getFiles",
        query({
          record_collection_time: {
            match: { gt: "2026-04-01T00:00:00Z", lte: "2026-12-31T00:00:00Z" },
          },
        }),
      )
    ).json()) as { results: Row[] };
    expect(byTime.results.map((file) => file.file_id)).toEqual(["b"]);
  });

  it("shows only the layers that match a layer filter", async () => {
    const body = (await (
      await post("/getFiles", query({ layer_name: match("roads") }))
    ).json()) as { results: Array<{ file_id: string; layer: unknown[] }> };
    expect(body.results.map((file) => file.file_id)).toEqual(["a"]);
    expect(body.results[0]?.layer).toHaveLength(1);
  });

  it("returns an empty list for an unknown item", async () => {
    const response = await post(
      "/getFiles",
      query({ fetchPaging: false, item_id: match("NOPE") }),
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ results: [] });
  });

  it("pages the files when fetchPaging is true", async () => {
    const body = (await (
      await post("/getFiles", query({ size: 1, item_id: match("ITEM-1") }))
    ).json()) as FeaturesBody;
    expect(body.results).toHaveLength(1);
    expect(body).toMatchObject({ hasMoreResults: true, nextPage: 2 });
  });
});

describe("/countEntities", () => {
  it("counts per file and layer", async () => {
    const first = await post(
      "/countEntities",
      query({ file_id: match("a"), layer_name: match("poles") }),
    );
    const second = await post(
      "/countEntities",
      query({ file_id: match("b"), layer_name: match("poles") }),
    );
    expect(await first.json()).toEqual({ count: 12 });
    expect(await second.json()).toEqual({ count: 1 });
  });

  it("sums every layer that matches the filters", async () => {
    const byLayerName = await post(
      "/countEntities",
      query({ layer_name: match("poles") }),
    );
    const everything = await post("/countEntities", query());
    expect(await byLayerName.json()).toEqual({ count: 13 });
    expect(await everything.json()).toEqual({ count: 16 });
  });

  it("counts zero for an unknown item", async () => {
    const response = await post(
      "/countEntities",
      query({ item_id: match("NOPE") }),
    );
    expect(await response.json()).toEqual({ count: 0 });
  });
});

describe("/features", () => {
  it("returns flat rows with the file metadata and the attribute string", async () => {
    const response = await post(
      "/features",
      query({ size: 3, file_id: match("a"), layer_name: match("poles") }),
    );
    const body = (await response.json()) as FeaturesBody;
    expect(response.status).toBe(200);
    expect(body).toMatchObject({ hasMoreResults: true, nextPage: 2 });
    expect(body.results.map((row) => row.feature_id)).toEqual([
      "f-0",
      "f-1",
      "f-2",
    ]);
    expect(body.results[0]).toMatchObject({
      geometry: "POINT (34.0 32.0)",
      layer_name: "poles",
      geometry_type: "Point",
      file_id: "a",
      item_id: "ITEM-1",
      file_name: "a.gdb",
      file_md5: "md5",
      record_collection_time: "2026-03-01T00:00:00Z",
      feature_attributes: '[{"key":"name","value":"n0"}]',
    });
  });

  it("pages across the matching layers until the last page", async () => {
    const seen: string[] = [];
    let page = 1;
    let hasMore = true;
    while (hasMore) {
      const body = (await (
        await post("/features", query({ size: 5, page }))
      ).json()) as FeaturesBody;
      seen.push(
        ...body.results.map(
          (row) => `${String(row.file_id)}/${String(row.layer_name)}`,
        ),
      );
      hasMore = body.hasMoreResults;
      page = body.nextPage ?? page;
    }
    expect(seen).toHaveLength(16);
    expect(seen.slice(0, 12).every((entry) => entry === "a/poles")).toBe(true);
    expect(seen.slice(12, 15)).toEqual(["a/roads", "a/roads", "a/roads"]);
    expect(seen[15]).toBe("b/poles");
  });

  it("returns an empty last page without a next page", async () => {
    const body = (await (
      await post("/features", query({ page: 9 }))
    ).json()) as FeaturesBody;
    expect(body).toEqual({
      results: [],
      hasMoreResults: false,
      nextPage: null,
    });
  });
});

describe("payload validation", () => {
  it.each([
    ["fetchPaging is missing", { size: 10 }, "invalid_fetchPaging"],
    ["size is too large", query({ size: 10_001 }), "invalid_size"],
    ["page is zero", query({ page: 0 }), "invalid_page"],
    ["a field is not a match", query({ item_id: "ITEM-1" }), "invalid_item_id"],
    ["a match is empty", query({ item_id: match() }), "invalid_item_id"],
    [
      "a field is unknown",
      query({ colour: match("red") }),
      "unknown_field_colour",
    ],
    [
      "the time range is not a date",
      query({ record_collection_time: { match: { lte: "soon" } } }),
      "invalid_record_collection_time",
    ],
    [
      "the time range has no bound",
      query({ record_collection_time: { match: {} } }),
      "invalid_record_collection_time",
    ],
  ])("returns 400 when %s", async (_label, payload, code) => {
    const response = await post("/features", payload);
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: code });
  });

  it("returns 404 for an unknown route and 405 for GET", async () => {
    expect((await post("/nope", query())).status).toBe(404);
    const response = await fetch(`${baseUrl}/getFiles`, {
      headers: AUTH_HEADERS,
    });
    expect(response.status).toBe(405);
  });
});

describe.each(["/getFiles", "/countEntities", "/features"])(
  "mock file API auth on %s",
  (route) => {
    it("accepts the configured pair", async () => {
      expect((await post(route, query())).status).toBe(200);
    });

    it.each([
      ["username is missing", { Authorization: CREDENTIALS.authorization }],
      ["Authorization is missing", { username: CREDENTIALS.username }],
      [
        "username is wrong",
        { username: "other", Authorization: CREDENTIALS.authorization },
      ],
      [
        "Authorization is wrong",
        { username: CREDENTIALS.username, Authorization: "nope" },
      ],
      ["both are empty", { username: "", Authorization: "" }],
    ])("returns 401 when %s", async (_label, headers) => {
      const response = await post(route, query(), headers);
      expect(response.status).toBe(401);
      expect(await response.json()).toEqual({ error: "unauthorized" });
    });
  },
);
