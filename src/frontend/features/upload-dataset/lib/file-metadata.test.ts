import { describe, expect, it } from "vitest";

import {
  isSupportedUploadFile,
  uploadFileExtensionLabel,
  uploadFileSizeLabel,
} from "./file-metadata";

describe("upload file metadata", () => {
  it("labels a geodatabase zip and a plain extension", () => {
    expect(uploadFileExtensionLabel("cities.gdb.zip")).toBe("GDB");
    expect(uploadFileExtensionLabel("roads.shp")).toBe("SHP");
    expect(uploadFileExtensionLabel("readme")).toBe("");
  });

  it("formats the byte size and rejects an unsupported name", () => {
    expect(uploadFileSizeLabel(512)).toBe("512 B");
    expect(isSupportedUploadFile("cities.csv")).toBe(true);
    expect(isSupportedUploadFile("photo.png")).toBe(false);
  });
});
