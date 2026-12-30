import { afterEach, beforeEach, describe, expect, it } from "vitest";

import {
  EXACTLY_ONE_QUERY_FIELD,
  QUERY_FIELD_NOT_CONFIGURED,
  sourceSearchFields,
} from "../../../service/file-service/query-fields";

beforeEach(() => {
  process.env.MANAGE_DATABASE_URL =
    "postgres://mario:mario@localhost:5432/mario_manage";
  process.env.WORK_DATABASE_URL =
    "postgres://mario:mario@localhost:5434/mario_work";
  process.env.AUTH_JWT_SECRET = "dev-only-change-me-jwt-secret-32b";
  process.env.FILE_UPLOAD_SOURCES = JSON.stringify([
    {
      id: "files",
      name: "Files",
      base_api: "http://files.test",
      query_fields: ["item_id", "file_id"],
    },
  ]);
});

afterEach(() => {
  delete process.env.FILE_UPLOAD_SOURCES;
});

describe("sourceSearchFields", () => {
  it("returns the single configured field that was sent", () => {
    expect(sourceSearchFields("files", { file_id: ["FILE-1"] })).toEqual({
      file_id: ["FILE-1"],
    });
  });

  it("rejects a field the source does not allow", () => {
    expect(() =>
      sourceSearchFields("files", { file_name: ["city.gdb"] }),
    ).toThrow(`${QUERY_FIELD_NOT_CONFIGURED}: file_name`);
  });

  it("rejects more than one search field", () => {
    expect(() =>
      sourceSearchFields("files", {
        item_id: ["ITEM-1"],
        file_id: ["FILE-1"],
      }),
    ).toThrow(EXACTLY_ONE_QUERY_FIELD);
  });
});
