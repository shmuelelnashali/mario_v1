import { formatUploadBytes } from "./upload-progress";
import { hasAllowedUploadExtension } from "./allowed-upload-extension";

export function uploadFileExtensionLabel(fileName: string): string {
  const lower = fileName.toLowerCase();
  if (lower.endsWith(".gdb.zip")) {
    return "GDB";
  }
  const extension = fileName.split(".").at(-1);
  return extension && extension !== fileName ? extension.toUpperCase() : "";
}

export function uploadFileSizeLabel(sizeBytes: number): string {
  return formatUploadBytes(sizeBytes);
}

export function isSupportedUploadFile(fileName: string): boolean {
  return hasAllowedUploadExtension(fileName);
}
