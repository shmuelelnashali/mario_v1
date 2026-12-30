import { beforeEach, describe, expect, it } from "vitest";

import { resolveSafeExtractPath, sanitizeUploadFileName } from "./temp";

describe("temp storage helpers", () => {
  beforeEach(() => {
    process.env.MANAGE_DATABASE_URL =
      "postgres://mario:mario@localhost:5432/mario_manage";
    process.env.WORK_DATABASE_URL =
      "postgres://mario:mario@localhost:5434/mario_work";
    process.env.AUTH_JWT_SECRET = "dev-only-change-me-jwt-secret-32b";
    process.env.UPLOAD_TEMP_DIR = "/tmp/mario-uploads";
  });

  it("sanitizes file names", () => {
    expect(sanitizeUploadFileName("../../etc/passwd")).toBe("passwd");
    expect(sanitizeUploadFileName("roads (1).csv")).toContain("roads");
  });

  it("blocks zip-slip paths", () => {
    expect(() =>
      resolveSafeExtractPath("/tmp/mario-uploads/abc", "../escape.txt"),
    ).toThrow();
  });
});
