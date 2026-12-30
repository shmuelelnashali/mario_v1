import { afterEach, describe, expect, it, vi } from "vitest";

import { createFileServiceClient } from "../../../service/file-service/client";
import type { FileSourceQuery } from "../../../service/file-service/types";

const connection = {
  baseUrl: "http://files.test/",
  username: "reader",
  authorization: "secret",
};

const payload: FileSourceQuery = { item_id: ["ITEM-1"] };

function mockFetch(...responses: Array<Response | Error>) {
  const queue = [...responses];
  const fetchMock = vi.fn((url: string, init: RequestInit) => {
    void url;
    void init;
    const next = queue.length > 1 ? queue.shift() : queue[0];
    return next instanceof Error
      ? Promise.reject(next)
      : Promise.resolve((next as Response).clone());
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

const sleep = vi.fn(() => Promise.resolve());

function client() {
  return createFileServiceClient(connection, { sleep });
}

afterEach(() => {
  vi.unstubAllGlobals();
  sleep.mockClear();
});

describe("createFileServiceClient requests", () => {
  it("sends the three headers and a JSON body on every call", async () => {
    const fetchMock = mockFetch(json({ count: 7 }));

    await expect(client().countEntities(payload)).resolves.toBe(7);

    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe("http://files.test/countEntities");
    expect(init?.method).toBe("POST");
    expect(init?.headers).toEqual({
      "Content-Type": "application/json",
      username: "reader",
      Authorization: "secret",
    });
    expect(JSON.parse(init?.body as string)).toEqual({
      fetchPaging: true,
      size: 10000,
      item_id: { match: ["ITEM-1"] },
    });
  });

  it("skips TLS verification through a dispatcher", async () => {
    const fetchMock = mockFetch(json({ count: 1 }));

    await client().countEntities(payload);

    const init = fetchMock.mock.calls[0]?.[1] as unknown as {
      dispatcher?: unknown;
    };
    expect(init.dispatcher).toBeDefined();
  });

  it("forces fetchPaging to false on getFiles", async () => {
    const fetchMock = mockFetch(json({ results: [] }));

    await client().getFiles(payload);

    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe("http://files.test/getFiles");
    expect(JSON.parse(init?.body as string)).toMatchObject({
      fetchPaging: false,
      item_id: { match: ["ITEM-1"] },
    });
  });

  it("sends the page and filters to features and reads the paging fields", async () => {
    const fetchMock = mockFetch(
      json({
        results: [{ geometry: "POINT (1 2)" }],
        hasMoreResults: true,
        nextPage: 2,
      }),
    );

    await expect(client().features({ ...payload, page: 1 })).resolves.toEqual({
      results: [{ geometry: "POINT (1 2)" }],
      hasMoreResults: true,
      nextPage: 2,
    });
    expect(JSON.parse(fetchMock.mock.calls[0]?.[1]?.body as string)).toEqual({
      fetchPaging: true,
      size: 10000,
      page: 1,
      item_id: { match: ["ITEM-1"] },
    });
  });

  it("treats a missing nextPage on the last page as null", async () => {
    mockFetch(json({ results: [], hasMoreResults: false }));

    await expect(client().features(payload)).resolves.toEqual({
      results: [],
      hasMoreResults: false,
      nextPage: null,
    });
  });
});

describe("getFiles metadata", () => {
  it("returns files with their layers", async () => {
    mockFetch(
      json({
        results: [
          {
            file_id: "f1",
            item_id: "ITEM-1",
            file_name: "f1.gdb.zip",
            file_path: "/data/f1.gdb.zip",
            file_md5: "abc",
            extension: "gdb.zip",
            record_collection_time: "2026-11-03T09:30:00Z",
            create_date: "2026-11-03T10:00:00Z",
            last_modified_date: "2026-11-03T10:05:00Z",
            file_feturecount: 3300,
            layer: [
              {
                name: "poles",
                fields: [{ alias: "Pole", key: "pole_no" }],
                spatialReference: {
                  epsg: 4326,
                  wkt: "GEOGCS[...]",
                  isGuessed: false,
                  name: "WGS 84",
                },
                geometryType: "point",
              },
            ],
          },
        ],
      }),
    );

    await expect(client().getFiles(payload)).resolves.toEqual([
      {
        file_id: "f1",
        item_id: "ITEM-1",
        file_name: "f1.gdb.zip",
        file_path: "/data/f1.gdb.zip",
        file_md5: "abc",
        extension: "gdb.zip",
        record_collection_time: "2026-11-03T09:30:00Z",
        create_date: "2026-11-03T10:00:00Z",
        last_modified_date: "2026-11-03T10:05:00Z",
        file_features_count: 3300,
        layer: [
          {
            name: "poles",
            fields: [{ alias: "Pole", key: "pole_no" }],
            spatialReference: {
              epsg: 4326,
              wkt: "GEOGCS[...]",
              isGuessed: false,
              name: "WGS 84",
            },
            geometryType: "point",
          },
        ],
      },
    ]);
  });

  it("turns missing or malformed metadata into null instead of failing", async () => {
    mockFetch(
      json({
        results: [
          {
            file_id: "f1",
            item_id: "ITEM-1",
            file_featurecount: "many",
            layer: [{ name: "a", geometryType: 5 }],
          },
        ],
      }),
    );

    await expect(client().getFiles(payload)).resolves.toEqual([
      {
        file_id: "f1",
        item_id: "ITEM-1",
        file_name: null,
        file_path: null,
        file_md5: null,
        extension: null,
        record_collection_time: null,
        create_date: null,
        last_modified_date: null,
        file_features_count: null,
        layer: [
          {
            name: "a",
            fields: [],
            spatialReference: null,
            geometryType: null,
          },
        ],
      },
    ]);
  });
});

describe("file service errors and retries", () => {
  it("maps rejected credentials to 503 without retrying", async () => {
    const fetchMock = mockFetch(json({ error: "unauthorized" }, 401));

    await expect(client().getFiles(payload)).rejects.toMatchObject({
      status: 503,
      message: "File service rejected the credentials",
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("maps 404 to not found without retrying", async () => {
    const fetchMock = mockFetch(json({ error: "not_found" }, 404));

    await expect(client().features(payload)).rejects.toMatchObject({
      status: 404,
      message: "File or layer not found in the file service",
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("retries getFiles three times, 3 seconds apart, then throws", async () => {
    const fetchMock = mockFetch(json({ error: "boom" }, 500));

    await expect(client().getFiles(payload)).rejects.toMatchObject({
      status: 503,
      message: "File service /getFiles failed with HTTP 500",
    });
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(sleep.mock.calls).toEqual([[3000], [3000]]);
  });

  it("recovers when a retry succeeds", async () => {
    const fetchMock = mockFetch(
      json({ error: "boom" }, 500),
      json({ results: [] }),
    );

    await expect(client().getFiles(payload)).resolves.toEqual([]);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("retries a failed features page three times, 10 seconds apart", async () => {
    const fetchMock = mockFetch(new Error("connection reset"));

    await expect(client().features(payload)).rejects.toMatchObject({
      status: 503,
      message: "File service is unreachable",
    });
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(sleep.mock.calls).toEqual([[10000], [10000]]);
  });

  it("does not retry countEntities", async () => {
    const fetchMock = mockFetch(json({ error: "boom" }, 502));

    await expect(client().countEntities(payload)).rejects.toMatchObject({
      status: 503,
      message: "File service /countEntities failed with HTTP 502",
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(sleep).not.toHaveBeenCalled();
  });

  it("does not retry bad data", async () => {
    const fetchMock = mockFetch(json({ count: "x" }));

    await expect(client().countEntities(payload)).rejects.toMatchObject({
      status: 503,
      message: "File service /countEntities returned bad data",
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
