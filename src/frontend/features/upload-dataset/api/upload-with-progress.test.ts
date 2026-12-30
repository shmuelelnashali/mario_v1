import { afterEach, describe, expect, it, vi } from "vitest";

import { configureApiClient } from "@/shared/api/client";
import { createIngestionUpload } from "@/shared/api/generated";

import { createUploadProgressFetch } from "./upload-with-progress";

type ProgressListener = ((event: ProgressEvent) => void) | null;

class MockXHR {
  static latest: MockXHR | null = null;

  method = "";
  url = "";
  status = 201;
  statusText = "Created";
  responseText = "";
  upload: { onprogress: ProgressListener } = { onprogress: null };
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  onabort: (() => void) | null = null;
  headers = new Map<string, string>();

  constructor() {
    MockXHR.latest = this;
  }

  open(method: string, url: string) {
    this.method = method;
    this.url = url;
  }

  setRequestHeader(name: string, value: string) {
    this.headers.set(name, value);
  }

  send() {
    this.responseText = JSON.stringify(uploadBody);
    this.upload.onprogress?.({
      loaded: 5,
      total: 10,
      lengthComputable: true,
    } as ProgressEvent);
    this.onload?.();
  }

  abort() {
    this.onabort?.();
  }

  getAllResponseHeaders() {
    return "content-type: application/json";
  }
}

const uploadBody = {
  upload_id: "UPL-1",
  original_file_name: "sample.csv",
  size_bytes: 12,
  detected_format: "csv",
  status: "uploaded",
  checksum_sha256: null,
  dataset_id: null,
  catalog_id: null,
  layers: [],
  run_id: null,
  inspect_loaded: null,
  inspect_total: null,
};

describe("createUploadProgressFetch", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    MockXHR.latest = null;
  });

  it("reports progress and returns the 201 upload through the generated client", async () => {
    vi.stubGlobal("XMLHttpRequest", MockXHR);
    configureApiClient();
    const onProgress = vi.fn();
    const file = new File(["a,b"], "sample.csv", { type: "text/csv" });

    const { data, error } = await createIngestionUpload({
      body: { file },
      query: { batch_id: "BAT-1" },
      fetch: createUploadProgressFetch(onProgress),
    });

    expect(error).toBeUndefined();
    expect(data?.upload_id).toBe("UPL-1");
    expect(MockXHR.latest?.method).toBe("POST");
    expect(MockXHR.latest?.url).toContain("/api/ingestion/uploads");
    expect(onProgress).toHaveBeenCalledWith({ loaded: 5, total: 10 });
  });

  it("rejects with AbortError when the upload is aborted", async () => {
    class AbortingXHR extends MockXHR {
      override send() {
        this.abort();
      }
    }
    vi.stubGlobal("XMLHttpRequest", AbortingXHR);
    configureApiClient();
    const file = new File(["a,b"], "sample.csv", { type: "text/csv" });

    await expect(
      createIngestionUpload({
        body: { file },
        query: { batch_id: "BAT-1" },
        fetch: createUploadProgressFetch(() => undefined),
      }),
    ).rejects.toMatchObject({ name: "AbortError" });
  });
});
