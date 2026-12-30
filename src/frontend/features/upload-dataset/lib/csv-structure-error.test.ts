import { describe, expect, it } from "vitest";

import { copy } from "@/shared/copy";

import {
  CSV_STRUCTURE_ERROR_DETAIL,
  hebrewCsvStructureMessage,
} from "./csv-structure-error";

describe("hebrewCsvStructureMessage", () => {
  it("maps the stable CSV structure detail to Hebrew copy", () => {
    expect(hebrewCsvStructureMessage(CSV_STRUCTURE_ERROR_DETAIL)).toBe(
      copy.upload.invalidCsv,
    );
  });

  it("returns null for unrelated messages", () => {
    expect(hebrewCsvStructureMessage("index failed")).toBeNull();
    expect(hebrewCsvStructureMessage(null)).toBeNull();
  });
});
