import { describe, expect, it } from "vitest";

import {
  formatUploadBytes,
  formatUploadProgress,
  uploadPercent,
} from "./upload-progress";

describe("upload progress", () => {
  it("rounds the percent and caps it at 100", () => {
    expect(uploadPercent({ loaded: 1, total: 3 })).toBe(33);
    expect(uploadPercent({ loaded: 0, total: 0 })).toBe(0);
    expect(uploadPercent({ loaded: 150, total: 100 })).toBe(100);
  });

  it("rounds byte sizes and joins loaded with total", () => {
    expect(formatUploadBytes(512)).toBe("512 B");
    expect(formatUploadBytes(1536)).toBe("1.5 KB");
    expect(formatUploadBytes(2.5 * 1024 * 1024)).toBe("2.5 MB");
    expect(formatUploadProgress({ loaded: 512, total: 1024 })).toBe(
      "512 B / 1.0 KB",
    );
  });
});
