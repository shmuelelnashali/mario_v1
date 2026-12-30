import { describe, expect, it } from "vitest";

import {
  hasAllowedUploadExtension,
  UPLOAD_FILE_ACCEPT,
} from "./allowed-upload-extension";

describe("hasAllowedUploadExtension", () => {
  it("accepts the final extension, including a geodatabase zip", () => {
    expect(hasAllowedUploadExtension("cities.csv")).toBe(true);
    expect(hasAllowedUploadExtension("Cities.CSV")).toBe(true);
    expect(hasAllowedUploadExtension("table.tsv")).toBe(true);
    expect(hasAllowedUploadExtension("sheet.xlsx")).toBe(true);
    expect(hasAllowedUploadExtension("legacy.xls")).toBe(true);
    expect(hasAllowedUploadExtension("parcels.geojson")).toBe(true);
    expect(hasAllowedUploadExtension("Parcels.GEOJSON")).toBe(true);
    expect(hasAllowedUploadExtension("roads.shp")).toBe(true);
    expect(hasAllowedUploadExtension("layers.zip")).toBe(true);
    expect(hasAllowedUploadExtension("cities.gdb.zip")).toBe(true);
    expect(UPLOAD_FILE_ACCEPT.split(",")).toEqual([
      ".csv",
      ".tsv",
      ".json",
      ".geojson",
      ".xlsx",
      ".xls",
      ".shp",
      ".zip",
      ".gdb.zip",
    ]);
  });

  it("rejects a different extension", () => {
    expect(hasAllowedUploadExtension("photo.png")).toBe(false);
    expect(hasAllowedUploadExtension("notes.txt")).toBe(false);
    expect(hasAllowedUploadExtension("readme")).toBe(false);
  });
});
