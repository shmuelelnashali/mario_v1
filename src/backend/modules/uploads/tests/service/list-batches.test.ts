import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/modules/identity/public", () => ({
  requireActor: vi.fn(),
  getCurrentUser: vi.fn(),
  getAuthzSnapshot: vi.fn(),
}));

vi.mock("../../repository", () => ({
  listUploadBatches: vi.fn(),
  countUploadBatches: vi.fn(),
  listUploadsForBatchIds: vi.fn(),
}));

vi.mock("../../service/approval-counts", () => ({
  approvalCountsForDatasets: vi.fn(),
}));

import { ForbiddenError } from "@/core/errors";
import {
  getAuthzSnapshot,
  getCurrentUser,
  requireActor,
} from "@/modules/identity/public";

import * as repo from "../../repository";
import { approvalCountsForDatasets } from "../../service/approval-counts";
import {
  listUploadBatches,
  listUploadBatchesForPage,
} from "../../service/list-batches";

const getActor = vi.mocked(requireActor);
const currentUser = vi.mocked(getCurrentUser);
const authzSnapshot = vi.mocked(getAuthzSnapshot);
const listRows = vi.mocked(repo.listUploadBatches);
const countRows = vi.mocked(repo.countUploadBatches);
const listFiles = vi.mocked(repo.listUploadsForBatchIds);
const approvalCounts = vi.mocked(approvalCountsForDatasets);

const user = {
  id: "USR-1",
  email: "a@example.com",
  displayName: "Ada",
  isSuperAdmin: false,
  tokenVersion: 0,
  disabledAt: null,
};

function actor(overrides?: { isSuperAdmin?: boolean; catalogIds?: string[] }) {
  getActor.mockResolvedValue({
    user: { ...user, isSuperAdmin: overrides?.isSuperAdmin ?? false },
    snap: {
      user: { ...user, isSuperAdmin: overrides?.isSuperAdmin ?? false },
      global: new Set(),
      membershipPermissions: new Map(),
      teamsForCatalog: new Map(),
      catalogIds: new Set(overrides?.catalogIds ?? ["CAT-1"]),
    },
  });
}

function request(query = ""): Request {
  return new Request(`http://localhost/api/ingestion/upload-batches${query}`);
}

const batchRow = {
  id: "BAT-1",
  name: "roads.csv",
  uploadedBy: "USR-1",
  catalogId: "CAT-1",
  fileCount: 2,
  createdAt: new Date("2026-01-15T10:00:00.000Z"),
  uploaderDisplayName: "Ada",
  catalogName: "Roads",
};

describe("listUploadBatches", () => {
  beforeEach(() => {
    getActor.mockReset();
    listRows.mockReset();
    countRows.mockReset();
    listFiles.mockReset();
    approvalCounts.mockReset();
    actor();
    listRows.mockResolvedValue([batchRow]);
    countRows.mockResolvedValue(1);
    listFiles.mockResolvedValue([
      {
        id: "UPL-1",
        batchId: "BAT-1",
        originalFileName: "roads.csv",
        status: "completed",
        datasetId: "DST-1",
        catalogId: "CAT-1",
        createdAt: new Date("2026-01-15T10:00:00.000Z"),
      },
      {
        id: "UPL-2",
        batchId: "BAT-1",
        originalFileName: "cities.csv",
        status: "completed",
        datasetId: "DST-2",
        catalogId: "CAT-1",
        createdAt: new Date("2026-01-15T10:01:00.000Z"),
      },
    ]);
    approvalCounts.mockResolvedValue({
      approved_count: 3,
      in_progress_count: 1,
    });
  });

  it("lists only the caller's batches by default", async () => {
    const response = await listUploadBatches(request());

    expect(listRows).toHaveBeenCalledWith(
      expect.objectContaining({
        uploadedBy: "USR-1",
        catalogIds: undefined,
        limit: 10,
        offset: 0,
      }),
    );
    expect(response.items[0]).toMatchObject({
      batch_id: "BAT-1",
      name: "roads.csv (2)",
      file_count: 2,
      dataset_ids: ["DST-1", "DST-2"],
      approved_count: 3,
      in_progress_count: 1,
    });
    expect(response.total).toBe(1);
  });

  it("limits all-uploads to catalogs the caller can access", async () => {
    await listUploadBatches(request("?scope=all"));

    expect(listRows).toHaveBeenCalledWith(
      expect.objectContaining({
        uploadedBy: undefined,
        catalogIds: ["CAT-1"],
      }),
    );
  });

  it("pages with an allowed page size", async () => {
    await listUploadBatches(request("?page=3&page_size=5"));

    expect(listRows).toHaveBeenCalledWith(
      expect.objectContaining({
        limit: 5,
        offset: 10,
      }),
    );
  });

  it("rejects a catalog the caller cannot access", async () => {
    await expect(
      listUploadBatches(request("?catalog_id=CAT-9")),
    ).rejects.toBeInstanceOf(ForbiddenError);
    expect(listRows).not.toHaveBeenCalled();
  });

  it("rejects a page size outside 5, 10, 20, and 50", async () => {
    await expect(listUploadBatches(request("?page_size=7"))).rejects.toThrow(
      "Validation failed",
    );
  });

  it("lists batches for the files page with the same mine default", async () => {
    currentUser.mockResolvedValue(user);
    authzSnapshot.mockResolvedValue({
      user,
      global: new Set(),
      membershipPermissions: new Map(),
      teamsForCatalog: new Map(),
      catalogIds: new Set(["CAT-1"]),
    });

    const response = await listUploadBatchesForPage({});

    expect(listRows).toHaveBeenCalledWith(
      expect.objectContaining({
        uploadedBy: "USR-1",
        limit: 10,
        offset: 0,
      }),
    );
    expect(response.items).toHaveLength(1);
  });
});
