const OFFERED_UPLOAD_EXTENSIONS = [
  ".csv",
  ".tsv",
  ".json",
  ".geojson",
  ".xlsx",
  ".xls",
  ".shp",
  ".zip",
  ".gdb.zip",
] as const;

export const UPLOAD_FILE_ACCEPT = OFFERED_UPLOAD_EXTENSIONS.join(",");

export function hasAllowedUploadExtension(fileName: string): boolean {
  const lower = fileName.toLowerCase();
  if (lower.endsWith(".gdb.zip")) {
    return true;
  }
  const extension = lower.slice(lower.lastIndexOf("."));
  return OFFERED_UPLOAD_EXTENSIONS.some((allowed) => allowed === extension);
}
