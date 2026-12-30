import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/modules/identity/public", () => ({
  requireUserFromRequest: vi.fn(),
}));

vi.mock("../../repository", () => ({
  listUploadsForUser: vi.fn(),
}));

import { requireUserFromRequest } from "@/modules/identity/public";

import * as repo from "../../repository";
import { listUploads } from "../../service/list";

const getUser = vi.mocked(requireUserFromRequest);
const listUploadsForUser = vi.mocked(repo.listUploadsForUser);

function request(): Request {
  return new Request("http://localhost/api/ingestion/uploads", {
    method: "GET",
  });
}

describe("listUploads", () => {
  beforeEach(() => {
    getUser.mockReset();
    listUploadsForUser.mockReset();
  });

  it("lists only the current user's uploads", async () => {
    getUser.mockResolvedValue({
      id: "user-1",
      email: "a@example.com",
      displayName: "Alice",
      isSuperAdmin: false,
      tokenVersion: 0,
      disabledAt: null,
    });
    const createdAt = new Date("2026-01-15T10:00:00.000Z");
    listUploadsForUser.mockResolvedValue([
      {
        id: "UPL-1",
        originalFileName: "cities.csv",
        sizeBytes: 12,
        detectedFormat: "csv",
        status: "completed",
        datasetId: "DS-1",
        uploadedBy: "user-1",
        createdAt,
        uploaderDisplayName: "Alice",
      },
    ]);

    const response = await listUploads(request());

    expect(listUploadsForUser).toHaveBeenCalledWith({
      uploadedBy: "user-1",
    });
    expect(response).toEqual({
      items: [
        {
          upload_id: "UPL-1",
          original_file_name: "cities.csv",
          size_bytes: 12,
          detected_format: "csv",
          status: "completed",
          dataset_id: "DS-1",
          uploaded_by: "user-1",
          uploader_display_name: "Alice",
          created_at: "2026-01-15T10:00:00.000Z",
        },
      ],
    });
  });

  it("lists all uploads for a super-admin", async () => {
    getUser.mockResolvedValue({
      id: "admin-1",
      email: "admin@example.com",
      displayName: "Admin",
      isSuperAdmin: true,
      tokenVersion: 0,
      disabledAt: null,
    });
    listUploadsForUser.mockResolvedValue([]);

    await listUploads(request());

    expect(listUploadsForUser).toHaveBeenCalledWith({
      uploadedBy: undefined,
    });
  });
});
