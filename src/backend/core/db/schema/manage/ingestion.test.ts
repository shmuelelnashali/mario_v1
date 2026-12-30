import { readFileSync } from "node:fs";
import { join } from "node:path";

import { getTableName } from "drizzle-orm";
import { describe, expect, it } from "vitest";

import { ingestionUploadBatches, ingestionUploads } from "./ingestion";

describe("ingestion upload batch schema", () => {
  it("stores batch metadata and links each upload to a batch", () => {
    expect(getTableName(ingestionUploadBatches)).toBe(
      "ingestion_upload_batches",
    );
    expect(ingestionUploadBatches.name.name).toBe("name");
    expect(ingestionUploadBatches.uploadedBy.name).toBe("uploaded_by");
    expect(ingestionUploadBatches.catalogId.name).toBe("catalog_id");
    expect(ingestionUploadBatches.fileCount.name).toBe("file_count");
    expect(ingestionUploads.batchId.name).toBe("batch_id");
  });

  it("backfills one batch per existing upload in the manage migration", () => {
    const sql = readFileSync(
      join(
        process.cwd(),
        "src/backend/migrations/manage/0008_upload_batches.sql",
      ),
      "utf8",
    );
    expect(sql).toContain('INSERT INTO "ingestion_upload_batches"');
    expect(sql).toContain('UPDATE "ingestion_uploads"');
    expect(sql).toContain("'BAT-' || substr(\"id\", 5)");
  });
});
