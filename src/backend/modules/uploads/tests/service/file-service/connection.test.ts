import { afterEach, beforeEach, describe, expect, it } from "vitest";

import {
  listConfiguredSources,
  resolveFileServiceConnection,
} from "../../../service/file-service/connection";

const ENV_KEYS = [
  "FILE_UPLOAD_SOURCES",
  "FILE_UPLOAD_USERNAME",
  "FILE_UPLOAD_AUTHORIZATION",
] as const;

function setSources(sources: unknown[]) {
  process.env.FILE_UPLOAD_SOURCES = JSON.stringify(sources);
}

beforeEach(() => {
  process.env.MANAGE_DATABASE_URL =
    "postgres://mario:mario@localhost:5432/mario_manage";
  process.env.WORK_DATABASE_URL =
    "postgres://mario:mario@localhost:5434/mario_work";
  process.env.AUTH_JWT_SECRET = "dev-only-change-me-jwt-secret-32b";
  for (const key of ENV_KEYS) {
    delete process.env[key];
  }
});

afterEach(() => {
  for (const key of ENV_KEYS) {
    delete process.env[key];
  }
});

describe("resolveFileServiceConnection", () => {
  it("returns the source base URL with the global header pair", () => {
    setSources([
      { id: "file-service", name: "Files", base_api: "http://files.test" },
    ]);
    process.env.FILE_UPLOAD_USERNAME = "reader";
    process.env.FILE_UPLOAD_AUTHORIZATION = "secret";

    expect(resolveFileServiceConnection("file-service")).toEqual({
      baseUrl: "http://files.test",
      username: "reader",
      authorization: "secret",
    });
  });

  it("resolves each configured source by its id", () => {
    setSources([
      { id: "a", name: "A", base_api: "http://a.test" },
      { id: "b", name: "B", base_api: "http://b.test" },
    ]);
    process.env.FILE_UPLOAD_USERNAME = "reader";
    process.env.FILE_UPLOAD_AUTHORIZATION = "secret";

    expect(resolveFileServiceConnection("a").baseUrl).toBe("http://a.test");
    expect(resolveFileServiceConnection("b").baseUrl).toBe("http://b.test");
  });

  it("prefers the credentials set on the source", () => {
    setSources([
      {
        id: "north",
        name: "North",
        base_api: "http://north.test",
        username: "north-user",
        authorization: "north-secret",
      },
    ]);
    process.env.FILE_UPLOAD_USERNAME = "reader";
    process.env.FILE_UPLOAD_AUTHORIZATION = "secret";

    expect(resolveFileServiceConnection("north")).toEqual({
      baseUrl: "http://north.test",
      username: "north-user",
      authorization: "north-secret",
    });
  });

  it("fails clearly when no credentials are configured", () => {
    setSources([{ id: "a", name: "A", base_api: "http://a.test" }]);
    process.env.FILE_UPLOAD_USERNAME = "reader";

    expect(() => resolveFileServiceConnection("a")).toThrow(
      /credentials are not configured/,
    );
  });

  it("rejects an unknown source", () => {
    setSources([{ id: "a", name: "A", base_api: "http://a.test" }]);

    expect(() => resolveFileServiceConnection("other")).toThrow(
      /Unknown file-upload source/,
    );
  });

  it("rejects every source when none are configured", () => {
    expect(() => resolveFileServiceConnection("a")).toThrow(
      /Unknown file-upload source/,
    );
  });
});

describe("listConfiguredSources", () => {
  it("returns the configured sources in order", () => {
    setSources([
      { id: "a", name: "A", base_api: "http://a.test" },
      { id: "b", name: "B", base_api: "http://b.test" },
    ]);

    expect(listConfiguredSources().map((source) => source.id)).toEqual([
      "a",
      "b",
    ]);
  });

  it("defaults kind and query fields when the source omits them", () => {
    setSources([{ id: "a", name: "A", base_api: "http://a.test" }]);

    expect(listConfiguredSources()[0]).toMatchObject({
      kind: "file-service",
      queryFields: ["item_id"],
    });
  });
});
