import { copy } from "@/shared/copy";

export const CSV_STRUCTURE_ERROR_DETAIL =
  "CSV parse failed. Confirm the file is UTF-8 CSV text, not a spreadsheet archive.";

export function hebrewCsvStructureMessage(
  detail: string | null | undefined,
): string | null {
  if (detail === CSV_STRUCTURE_ERROR_DETAIL) {
    return copy.upload.invalidCsv;
  }
  return null;
}
