import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";

import { getManageDb } from "@/core/db/manage";
import { ingestionUploads, users } from "@/core/db/schema/manage";
import { createSystemId } from "@/core/ids";
import {
  findUploadById,
  insertUpload,
  updateUpload,
} from "@/modules/uploads/repository/ingestion";

describe("ingestion upload download statuses", () => {
  const userId = createSystemId("USR");
  const uploadId = createSystemId("UPL");
  const failedUploadId = createSystemId("UPL");
  let db: ReturnType<typeof getManageDb>;

  beforeAll(async () => {
    db = getManageDb();
    await db.insert(users).values({
      id: userId,
      email: `it-upload-dl-${userId.toLowerCase()}@example.com`,
      passwordHash: "x",
      displayName: "IT Upload Download",
    });
  });

  afterAll(async () => {
    await db
      .delete(ingestionUploads)
      .where(eq(ingestionUploads.uploadedBy, userId));
    await db.delete(users).where(eq(users.id, userId));
  });

  it("stores a downloading upload and promotes it to uploaded", async () => {
    await insertUpload({
      id: uploadId,
      originalFileName: "layer.csv",
      sizeBytes: 0,
      checksumSha256: null,
      tempPath: "/tmp/layer.csv",
      uploadedBy: userId,
      status: "downloading",
    });
    await updateUpload(uploadId, {
      status: "uploaded",
      sizeBytes: 42,
      checksumSha256: "abc",
    });

    const row = await findUploadById(uploadId);
    expect(row).toMatchObject({
      status: "uploaded",
      sizeBytes: 42,
      checksumSha256: "abc",
    });
  });

  it("accepts the download_failed status", async () => {
    await insertUpload({
      id: failedUploadId,
      originalFileName: "layer.csv",
      sizeBytes: 0,
      checksumSha256: null,
      tempPath: "/tmp/layer.csv",
      uploadedBy: userId,
      status: "downloading",
    });
    await updateUpload(failedUploadId, { status: "download_failed" });

    expect((await findUploadById(failedUploadId))?.status).toBe(
      "download_failed",
    );
  });
});
