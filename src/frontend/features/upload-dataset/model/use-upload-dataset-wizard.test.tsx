import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { configureApiClient } from "@/shared/api/client";
import { copy } from "@/shared/copy";

import { server } from "../../../../../tests/msw/server";
import type * as IngestionApi from "../api/ingestion";
import {
  shouldDismissRestoredImport,
  useUploadDatasetWizard,
} from "./use-upload-dataset-wizard";

const uploadFile = vi.fn();
const inspectUpload = vi.fn();
const fetchUpload = vi.fn();
const discardUpload = vi.fn();
const associateUpload = vi.fn();
const startImport = vi.fn();
const replace = vi.fn();
const searchParamsState = new URLSearchParams();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace }),
  usePathname: () => "/datasets",
  useSearchParams: () => searchParamsState,
}));

vi.mock("../api/ingestion", async (importOriginal) => {
  const actual = await importOriginal<typeof IngestionApi>();
  return {
    ...actual,
    uploadFile: ((...args: Parameters<typeof actual.uploadFile>) =>
      uploadFile(...args) as ReturnType<
        typeof actual.uploadFile
      >) as typeof actual.uploadFile,
    inspectUpload: ((...args: Parameters<typeof actual.inspectUpload>) =>
      inspectUpload(...args) as ReturnType<
        typeof actual.inspectUpload
      >) as typeof actual.inspectUpload,
    fetchUpload: ((...args: Parameters<typeof actual.fetchUpload>) =>
      fetchUpload(...args) as ReturnType<
        typeof actual.fetchUpload
      >) as typeof actual.fetchUpload,
    discardUpload: ((...args: Parameters<typeof actual.discardUpload>) =>
      discardUpload(...args) as ReturnType<
        typeof actual.discardUpload
      >) as typeof actual.discardUpload,
    associateUpload: ((...args: Parameters<typeof actual.associateUpload>) =>
      associateUpload(...args) as ReturnType<
        typeof actual.associateUpload
      >) as typeof actual.associateUpload,
    startImport: ((...args: Parameters<typeof actual.startImport>) =>
      startImport(...args) as ReturnType<
        typeof actual.startImport
      >) as typeof actual.startImport,
  };
});

function renderWizard() {
  configureApiClient();
  const client = new QueryClient();
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return { client, ...renderHook(() => useUploadDatasetWizard(), { wrapper }) };
}

function csvFile(name = "sample.csv") {
  return new File(["a,b\n1,2\n"], name, { type: "text/csv" });
}

function shpFile() {
  return new File(["shp"], "roads.shp");
}

class MockEventSource {
  onerror: ((event: Event) => void) | null = null;
  url: string;
  constructor(url: string) {
    this.url = url;
  }
  addEventListener() {}
  close() {}
}

function uploaded(uploadId: string, fileName: string) {
  return {
    upload_id: uploadId,
    original_file_name: fileName,
    size_bytes: 12,
    detected_format: "csv",
    status: "uploaded",
    checksum_sha256: null,
  };
}

function inspected(uploadId: string) {
  return {
    upload_id: uploadId,
    format: "csv",
    layers: [{ key: "cities", display_name: "Cities", row_count_estimate: 1 }],
    notes: [],
  };
}

describe("useUploadDatasetWizard", () => {
  beforeEach(() => {
    searchParamsState.delete("uploadId");
    searchParamsState.delete("uploadIds");
    replace.mockReset();
    fetchUpload.mockReset();
    discardUpload.mockReset();
    discardUpload.mockResolvedValue(undefined);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    uploadFile.mockReset();
    inspectUpload.mockReset();
    discardUpload.mockReset();
    associateUpload.mockReset();
    startImport.mockReset();
  });

  it("does not upload until a supported file is chosen", async () => {
    const { result } = renderWizard();

    await act(async () => {
      await result.current.submitUpload();
    });
    expect(uploadFile).not.toHaveBeenCalled();
    expect(result.current.canSubmit).toBe(false);

    act(() => {
      result.current.chooseFiles([csvFile()]);
    });
    expect(result.current.canSubmit).toBe(false);
    act(() => {
      result.current.setCatalogId("CAT-TEST-1");
    });
    expect(result.current.canSubmit).toBe(true);
  });

  it("keeps earlier files when more files are chosen later", () => {
    const { result } = renderWizard();

    act(() => {
      result.current.chooseFiles([csvFile("cities.csv")]);
    });
    const firstId = result.current.files[0]?.id;
    act(() => {
      result.current.chooseFiles([shpFile()]);
    });

    expect(result.current.files.map((item) => item.name)).toEqual([
      "cities.csv",
      "roads.shp",
    ]);
    expect(result.current.files[0]?.id).toBe(firstId);
  });

  it("removes one chosen file and keeps the rest", () => {
    const { result } = renderWizard();

    act(() => {
      result.current.chooseFiles([csvFile("cities.csv")]);
    });
    act(() => {
      result.current.chooseFiles([shpFile()]);
    });
    const removedId = result.current.files[0]?.id;
    act(() => {
      if (removedId) {
        result.current.removeFile(removedId);
      }
    });

    expect(result.current.files.map((item) => item.name)).toEqual([
      "roads.shp",
    ]);
    expect(discardUpload).not.toHaveBeenCalled();
  });

  it("uploads, inspects, and imports mixed files without a selection step", async () => {
    uploadFile.mockImplementation((file: File) =>
      Promise.resolve(
        uploaded(file.name === "roads.shp" ? "UPL-2" : "UPL-1", file.name),
      ),
    );
    inspectUpload.mockImplementation((uploadId: string) =>
      Promise.resolve(inspected(uploadId)),
    );
    associateUpload.mockImplementation((uploadId: string) =>
      Promise.resolve({
        dataset_id: uploadId === "UPL-2" ? "DST-2" : "DST-1",
      }),
    );
    startImport.mockImplementation((uploadId: string) =>
      Promise.resolve({
        run_id: uploadId === "UPL-2" ? "RUN-2" : "RUN-1",
        dataset_id: uploadId === "UPL-2" ? "DST-2" : "DST-1",
        upload_id: uploadId,
      }),
    );
    const { result } = renderWizard();

    act(() => {
      result.current.chooseFiles([csvFile(), shpFile()]);
      result.current.setCatalogId("CAT-TEST-1");
    });
    await act(async () => {
      await result.current.submitUpload();
    });

    expect(uploadFile).toHaveBeenCalledTimes(2);
    expect(inspectUpload).toHaveBeenCalledTimes(2);
    expect(associateUpload).toHaveBeenCalledTimes(2);
    expect(startImport).toHaveBeenCalledTimes(2);
    expect(result.current.uploadPhase).toBe("importing");
    act(() => {
      for (const item of result.current.files) {
        result.current.noteFileRun(item.id, "completed", null);
      }
    });
    expect(replace).toHaveBeenCalledWith("/datasets/DST-1");
    expect(result.current.dismissGeneration).toBe(1);
    expect(result.current.files).toEqual([]);
    expect(result.current.uploadPhase).toBe("idle");
  });

  it("creates one upload per layer, then inspects and imports each", async () => {
    const bodies: Array<Record<string, unknown>> = [];
    server.use(
      http.post(
        "/api/ingestion/file-services/:sourceId/uploads",
        async ({ request }) => {
          const body = (await request.json()) as {
            layers: Array<{ layer_name: string }>;
          };
          bodies.push(body);
          return HttpResponse.json(
            {
              uploads: body.layers.map((layer) => ({
                ...uploaded(
                  `UPL-${layer.layer_name}`,
                  `${layer.layer_name}.csv`,
                ),
                status: "downloading",
                dataset_id: null,
                catalog_id: null,
                layers: [],
                run_id: null,
                inspect_loaded: 0,
                inspect_total: 10,
              })),
            },
            { status: 201 },
          );
        },
      ),
    );
    fetchUpload.mockResolvedValue({ status: "uploaded" });
    inspectUpload.mockImplementation((id: string) =>
      Promise.resolve(inspected(id)),
    );
    associateUpload.mockImplementation((id: string) =>
      Promise.resolve({ dataset_id: id.replace("UPL", "DST") }),
    );
    startImport.mockImplementation((id: string) =>
      Promise.resolve({
        run_id: id.replace("UPL", "RUN"),
        dataset_id: id.replace("UPL", "DST"),
        upload_id: id,
      }),
    );
    const { result } = renderWizard();

    await act(async () => {
      await result.current.submitFileServiceUpload({
        sourceId: "file-service",
        catalogId: "CAT-TEST-1",
        queryField: "item_id",
        queryValue: "ITEM-1",
        uniteLayers: false,
        layers: [
          {
            fileId: "city",
            layerName: "poles",
            groupId: 1,
            fileFeaturesCount: 10,
            label: "City / poles",
          },
          {
            fileId: "water",
            layerName: "pipes",
            groupId: 2,
            fileFeaturesCount: 4,
            label: "Water / pipes",
          },
        ],
      });
    });

    expect(bodies).toHaveLength(1);
    expect(bodies[0]).toMatchObject({
      catalog_id: "CAT-TEST-1",
      query_fields: { item_id: ["ITEM-1"] },
      unite_layers: false,
    });
    expect(result.current.catalogId).toBe("CAT-TEST-1");
    expect(associateUpload).toHaveBeenCalledWith("UPL-poles", "CAT-TEST-1");
    expect(associateUpload).toHaveBeenCalledWith("UPL-pipes", "CAT-TEST-1");
    expect(result.current.uploadPhase).toBe("importing");
    expect(result.current.files).toEqual([
      expect.objectContaining({
        name: "City / poles",
        uploadId: "UPL-poles",
        status: "importing",
        runId: "RUN-poles",
      }),
      expect.objectContaining({
        name: "Water / pipes",
        uploadId: "UPL-pipes",
        status: "importing",
        runId: "RUN-pipes",
      }),
    ]);
  });

  it("makes one item per group when the layers are united", async () => {
    server.use(
      http.post("/api/ingestion/file-services/:sourceId/uploads", () =>
        HttpResponse.json(
          {
            uploads: [
              {
                ...uploaded("UPL-united", "poles.csv"),
                status: "downloading",
                dataset_id: null,
                catalog_id: null,
                layers: [],
                run_id: null,
              },
            ],
          },
          { status: 201 },
        ),
      ),
    );
    fetchUpload.mockResolvedValue({ status: "uploaded" });
    inspectUpload.mockImplementation((id: string) =>
      Promise.resolve(inspected(id)),
    );
    associateUpload.mockResolvedValue({ dataset_id: "DST-united" });
    startImport.mockResolvedValue({
      run_id: "RUN-united",
      dataset_id: "DST-united",
      upload_id: "UPL-united",
    });
    const { result } = renderWizard();
    const layer = (fileId: string) => ({
      fileId,
      layerName: "poles",
      groupId: 1,
      fileFeaturesCount: 5,
      label: `${fileId} / poles`,
    });

    await act(async () => {
      await result.current.submitFileServiceUpload({
        sourceId: "file-service",
        catalogId: "CAT-TEST-1",
        queryField: "item_id",
        queryValue: "ITEM-1",
        uniteLayers: true,
        layers: [layer("city"), layer("water")],
      });
    });

    expect(result.current.files).toHaveLength(1);
    expect(result.current.files[0]).toMatchObject({
      name: "poles",
      uploadId: "UPL-united",
    });
    expect(associateUpload).toHaveBeenCalledTimes(1);
  });

  it("shows the failure when a file-service download fails", async () => {
    server.use(
      http.post("/api/ingestion/file-services/:sourceId/uploads", () =>
        HttpResponse.json(
          {
            type: "about:blank",
            title: "File Service Unavailable",
            status: 503,
            detail: "File service is unreachable",
          },
          {
            status: 503,
            headers: { "content-type": "application/problem+json" },
          },
        ),
      ),
    );
    const { result } = renderWizard();

    await act(async () => {
      await result.current.submitFileServiceUpload({
        sourceId: "file-service",
        catalogId: "CAT-TEST-1",
        queryField: "item_id",
        queryValue: "ITEM-1",
        uniteLayers: false,
        layers: [
          {
            fileId: "city",
            layerName: "poles",
            groupId: 1,
            fileFeaturesCount: 10,
            label: "City / poles",
          },
        ],
      });
    });

    expect(inspectUpload).not.toHaveBeenCalled();
    expect(result.current.uploadPhase).toBe("idle");
    expect(result.current.error).toBe(copy.upload.fileServiceUnreachable);
    expect(result.current.files[0]).toMatchObject({ status: "failed" });
  });

  it("rejects an unsupported extension before upload", async () => {
    const { result } = renderWizard();

    act(() => {
      result.current.chooseFiles([new File(["x"], "photo.png")]);
    });
    await act(async () => {
      await result.current.submitUpload();
    });

    expect(result.current.error).toBe(copy.upload.unsupportedExtension);
    expect(uploadFile).not.toHaveBeenCalled();
    expect(result.current.uploadPhase).toBe("idle");
  });

  it("records upload progress and cancel skips inspect", async () => {
    uploadFile.mockImplementation(
      (
        _file: File,
        _batchId: string,
        options?: {
          signal?: AbortSignal;
          onProgress?: (progress: { loaded: number; total: number }) => void;
        },
      ) =>
        new Promise((_resolve, reject) => {
          options?.onProgress?.({ loaded: 40, total: 100 });
          options?.signal?.addEventListener("abort", () => {
            reject(
              new DOMException("The operation was aborted.", "AbortError"),
            );
          });
        }),
    );
    const { result } = renderWizard();

    act(() => {
      result.current.chooseFiles([csvFile()]);
      result.current.setCatalogId("CAT-TEST-1");
    });
    act(() => {
      void result.current.submitUpload();
    });

    await waitFor(() => {
      expect(result.current.uploadPhase).toBe("uploading");
      expect(result.current.files[0]?.uploadProgress).toEqual({
        loaded: 40,
        total: 100,
      });
    });

    act(() => {
      result.current.cancelUpload();
    });

    await waitFor(() => {
      expect(result.current.uploadPhase).toBe("idle");
      expect(result.current.error).toBe(copy.upload.uploadCancelled);
    });
    expect(inspectUpload).not.toHaveBeenCalled();
    expect(associateUpload).not.toHaveBeenCalled();
  });

  it("keeps the upload id and marks inspect error when inspect fails", async () => {
    uploadFile.mockResolvedValue(uploaded("UPL-1", "sample.csv"));
    inspectUpload.mockRejectedValue(new Error(copy.upload.inspectFailed));
    const { result } = renderWizard();

    act(() => {
      result.current.chooseFiles([csvFile()]);
      result.current.setCatalogId("CAT-TEST-1");
    });
    await act(async () => {
      await result.current.submitUpload();
    });

    expect(result.current.files[0]?.uploadId).toBe("UPL-1");
    expect(result.current.uploadErrorKind).toBe("inspect");
    expect(result.current.error).toBe(copy.upload.inspectFailed);
    expect(associateUpload).not.toHaveBeenCalled();
    expect(startImport).not.toHaveBeenCalled();
  });

  it("opens a completed upload on its dataset map", async () => {
    vi.stubGlobal("EventSource", MockEventSource);
    fetchUpload.mockResolvedValue({
      upload_id: "UPL-LIST",
      original_file_name: "roads.csv",
      size_bytes: 20,
      detected_format: "csv",
      status: "completed",
      checksum_sha256: null,
      dataset_id: "DST-9",
      catalog_id: "CAT-TEST-1",
      layers: [],
      run_id: "RUN-9",
    });
    const { result } = renderWizard();

    await act(async () => {
      await result.current.openUpload("UPL-LIST");
    });

    expect(fetchUpload).toHaveBeenCalledWith("UPL-LIST");
    expect(replace).toHaveBeenCalledWith("/datasets/DST-9");
    expect(startImport).not.toHaveBeenCalled();
  });

  it("applies a live imported row count from the run stream", async () => {
    class EmittingEventSource {
      static latest: EmittingEventSource | null = null;
      onerror: ((event: Event) => void) | null = null;
      private listeners = new Map<
        string,
        Set<(event: MessageEvent<string>) => void>
      >();

      constructor(url: string) {
        void url;
        EmittingEventSource.latest = this;
      }

      addEventListener(
        type: string,
        listener: (event: MessageEvent<string>) => void,
      ) {
        const set = this.listeners.get(type) ?? new Set();
        set.add(listener);
        this.listeners.set(type, set);
      }

      close() {}

      emit(type: string, data: unknown) {
        const event = { data: JSON.stringify(data) } as MessageEvent<string>;
        for (const listener of this.listeners.get(type) ?? []) {
          listener(event);
        }
      }
    }

    vi.stubGlobal("EventSource", EmittingEventSource);
    fetchUpload.mockResolvedValue({
      upload_id: "UPL-RUN",
      original_file_name: "roads.csv",
      size_bytes: 20,
      detected_format: "csv",
      status: "importing",
      checksum_sha256: null,
      dataset_id: "DST-2",
      catalog_id: "CAT-TEST-1",
      layers: [
        {
          key: "roads",
          display_name: "כבישים",
          selected: true,
          imported_rows: 4,
          column_config: null,
        },
      ],
      run_id: "RUN-LIVE",
    });
    const { http, HttpResponse } = await import("msw");
    const { server } = await import("../../../../../tests/msw/server");
    server.use(
      http.get("/api/runs/:runId", ({ params }) =>
        HttpResponse.json({
          id: params.runId,
          operation_type: "ingestion_import",
          status: "running",
          progress: 20,
          stage: "copying_raw:roads",
          error_message: null,
          cancel_requested: false,
          dataset_id: "DST-2",
          subject_id: "UPL-RUN",
          created_by: "USR-1",
          created_at: "2026-01-01T00:00:00.000Z",
          started_at: "2026-01-01T00:00:00.000Z",
          finished_at: null,
        }),
      ),
    );
    const { result } = renderWizard();

    await act(async () => {
      await result.current.openUpload("UPL-RUN");
    });
    act(() => {
      EmittingEventSource.latest?.emit("progress", {
        status: "running",
        progress: 30,
        stage: "indexing:roads",
        imported_rows: 6,
      });
    });

    await waitFor(() => {
      expect(result.current.progressLayers[0]?.importedRows).toBe(6);
    });
  });

  it("restores selected layers when an import is still running", async () => {
    vi.stubGlobal("EventSource", MockEventSource);
    fetchUpload.mockResolvedValue({
      upload_id: "UPL-RUN",
      original_file_name: "roads.csv",
      size_bytes: 20,
      detected_format: "csv",
      status: "importing",
      checksum_sha256: null,
      dataset_id: "DST-2",
      catalog_id: "CAT-TEST-1",
      layers: [
        {
          key: "roads",
          display_name: "כבישים",
          selected: true,
          imported_rows: 4,
          column_config: null,
        },
        {
          key: "skip",
          display_name: "לא",
          selected: false,
          imported_rows: null,
          column_config: null,
        },
      ],
      run_id: "RUN-2",
    });
    const { result } = renderWizard();

    await act(async () => {
      await result.current.openUpload("UPL-RUN");
    });

    expect(result.current.uploadPhase).toBe("importing");
    expect(result.current.progressLayers).toEqual([
      {
        key: "roads",
        displayName: "כבישים",
        rowCountEstimate: null,
        importedRows: 4,
      },
    ]);
  });

  it("does not resume removed steps for an upload that was never imported", async () => {
    fetchUpload.mockResolvedValue({
      upload_id: "UPL-OLD",
      original_file_name: "roads.csv",
      size_bytes: 20,
      detected_format: "csv",
      status: "inspected",
      checksum_sha256: null,
      dataset_id: null,
      catalog_id: null,
      layers: [],
      run_id: null,
    });
    const { result } = renderWizard();

    await act(async () => {
      await result.current.openUpload("UPL-OLD");
    });

    expect(result.current.uploadPhase).toBe("idle");
    expect(result.current.runId).toBeNull();
    expect(startImport).not.toHaveBeenCalled();
    expect(replace).toHaveBeenCalledWith("/datasets", { scroll: false });
  });

  it("does not reopen a selection list from the uploadIds query", async () => {
    searchParamsState.set("uploadIds", "UPL-1,UPL-2");
    fetchUpload.mockImplementation((uploadId: string) =>
      Promise.resolve({
        upload_id: uploadId,
        original_file_name: `${uploadId}.csv`,
        size_bytes: 20,
        detected_format: "csv",
        status: "inspected",
        checksum_sha256: null,
        dataset_id: null,
        catalog_id: null,
        layers: [],
        run_id: null,
        inspect_loaded: null,
        inspect_total: null,
      }),
    );
    const { result } = renderWizard();

    await waitFor(() => {
      expect(replace).toHaveBeenCalledWith("/datasets", { scroll: false });
    });
    expect(result.current.uploadPhase).toBe("idle");
    expect(result.current.files).toEqual([]);
  });

  it("clears inspected uploadIds instead of opening a selection list", async () => {
    fetchUpload.mockImplementation((uploadId: string) =>
      Promise.resolve({
        upload_id: uploadId,
        original_file_name: `${uploadId}.csv`,
        size_bytes: 20,
        detected_format: "csv",
        status: "inspected",
        checksum_sha256: null,
        dataset_id: null,
        catalog_id: null,
        layers: [],
        run_id: null,
        inspect_loaded: null,
        inspect_total: null,
      }),
    );
    const { result } = renderWizard();

    await act(async () => {
      await result.current.openUploadBatch(["UPL-1", "UPL-2"]);
    });

    expect(result.current.uploadPhase).toBe("idle");
    expect(result.current.files).toEqual([]);
    expect(replace).toHaveBeenCalledWith("/datasets", { scroll: false });
  });
});

describe("shouldDismissRestoredImport", () => {
  const finished = {
    previous: "completed",
    status: "completed",
    datasetId: "DST-1",
    uploadPhase: "importing",
    pathname: "/datasets",
  };

  it("unlocks a finished import restored on the datasets list", () => {
    expect(shouldDismissRestoredImport(finished)).toBe(true);
  });

  it("keeps the first transition to completed so the dataset can open", () => {
    expect(
      shouldDismissRestoredImport({ ...finished, previous: "running" }),
    ).toBe(false);
  });
});
