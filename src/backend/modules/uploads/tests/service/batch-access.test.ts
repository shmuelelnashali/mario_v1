import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/modules/identity/public", () => ({
  requireActor: vi.fn(),
  assertCanForRequest: vi.fn(),
}));

vi.mock("../../repository", () => ({
  findUploadBatchById: vi.fn(),
}));

import { ForbiddenError, NotFoundError } from "@/core/errors";
import { assertCanForRequest, requireActor } from "@/modules/identity/public";

import * as repo from "../../repository";
import {
  requireDeletableUploadBatch,
  requireVisibleUploadBatch,
} from "../../service/batch-access";

const getActor = vi.mocked(requireActor);
const assertCan = vi.mocked(assertCanForRequest);
const findBatch = vi.mocked(repo.findUploadBatchById);

const user = {
  id: "USR-1",
  email: "a@example.com",
  displayName: "Ada",
  isSuperAdmin: false,
  tokenVersion: 0,
  disabledAt: null,
};

function actor(catalogIds: string[]) {
  getActor.mockResolvedValue({
    user,
    snap: {
      user,
      global: new Set(),
      membershipPermissions: new Map(),
      teamsForCatalog: new Map(),
      catalogIds: new Set(catalogIds),
    },
  });
}

describe("upload batch access", () => {
  beforeEach(() => {
    getActor.mockReset();
    assertCan.mockReset();
    findBatch.mockReset();
    actor(["CAT-1"]);
  });

  it("hides another user's batch outside the caller's catalogs", async () => {
    findBatch.mockResolvedValue({
      id: "BAT-2",
      name: "secret.csv",
      uploadedBy: "USR-2",
      catalogId: "CAT-9",
      fileCount: 1,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    await expect(
      requireVisibleUploadBatch(
        new Request("http://localhost/api/ingestion/upload-batches/BAT-2"),
        "BAT-2",
      ),
    ).rejects.toBeInstanceOf(NotFoundError);
  });

  it("lets the owner delete a batch", async () => {
    findBatch.mockResolvedValue({
      id: "BAT-1",
      name: "roads.csv",
      uploadedBy: "USR-1",
      catalogId: "CAT-1",
      fileCount: 1,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    await expect(
      requireDeletableUploadBatch(
        new Request("http://localhost/api/ingestion/upload-batches/BAT-1"),
        "BAT-1",
      ),
    ).resolves.toMatchObject({ batch: { id: "BAT-1" } });
    expect(assertCan).not.toHaveBeenCalled();
  });

  it("requires upload permission to delete someone else's batch", async () => {
    findBatch.mockResolvedValue({
      id: "BAT-2",
      name: "roads.csv",
      uploadedBy: "USR-2",
      catalogId: "CAT-1",
      fileCount: 1,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    assertCan.mockRejectedValue(new ForbiddenError());

    await expect(
      requireDeletableUploadBatch(
        new Request("http://localhost/api/ingestion/upload-batches/BAT-2"),
        "BAT-2",
      ),
    ).rejects.toBeInstanceOf(ForbiddenError);
  });
});
