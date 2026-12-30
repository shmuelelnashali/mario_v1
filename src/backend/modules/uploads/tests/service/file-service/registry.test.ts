import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createFileSourceClient } from "../../../service/file-service/registry";

const ENV_KEYS = [
  "FILE_UPLOAD_SOURCES",
  "FILE_UPLOAD_USERNAME",
  "FILE_UPLOAD_AUTHORIZATION",
] as const;

beforeEach(() => {
  process.env.MANAGE_DATABASE_URL =
    "postgres://mario:mario@localhost:5432/mario_manage";
  process.env.WORK_DATABASE_URL =
    "postgres://mario:mario@localhost:5434/mario_work";
  process.env.AUTH_JWT_SECRET = "dev-only-change-me-jwt-secret-32b";
  process.env.FILE_UPLOAD_USERNAME = "reader";
  process.env.FILE_UPLOAD_AUTHORIZATION = "secret";
  process.env.FILE_UPLOAD_SOURCES = JSON.stringify([
    { id: "files", name: "Files", base_api: "http://files.test" },
  ]);
});

afterEach(() => {
  vi.unstubAllGlobals();
  for (const key of ENV_KEYS) {
    delete process.env[key];
  }
});

describe("createFileSourceClient", () => {
  it("uses the file-service adapter when kind is omitted", async () => {
    const fetchMock = vi.fn(() =>
      Promise.resolve(Response.json({ results: [] })),
    );
    vi.stubGlobal("fetch", fetchMock);

    await createFileSourceClient("files").getFiles({ item_id: ["ITEM-1"] });

    expect(fetchMock).toHaveBeenCalledWith(
      "http://files.test/getFiles",
      expect.objectContaining({ method: "POST" }),
    );
  });
});
