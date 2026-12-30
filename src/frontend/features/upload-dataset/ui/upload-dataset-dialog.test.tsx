import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { afterEach, describe, expect, it, vi } from "vitest";

import { server } from "../../../../../tests/msw/server";

import { copy } from "@/shared/copy";
import { TooltipProvider } from "@/shared/ui/tooltip";

import type { useUploadDatasetWizard } from "../model/use-upload-dataset-wizard";
import { UploadDatasetDialog } from "./upload-dataset-dialog";

const searchParamsState = new URLSearchParams();
const startOver = vi.fn();
const submitFileServiceUpload = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn() }),
  usePathname: () => "/datasets",
  useSearchParams: () => searchParamsState,
}));

let wizardOverrides: Partial<ReturnType<typeof useUploadDatasetWizard>> = {};

vi.mock("../model/use-upload-dataset-wizard", () => ({
  useUploadDatasetWizard: () => ({
    files: [],
    chosenFileName: null,
    catalogId: "",
    setCatalogId: vi.fn(),
    uploadId: null,
    datasetId: null,
    runId: null,
    error: null,
    uploadErrorKind: null,
    isBusy: false,
    isHydrating: false,
    uploadPhase: "idle",
    canSubmit: false,
    catalogsQuery: {
      data: [{ id: "CAT-1", display_name: "כבישים" }],
    },
    runProgress: {
      status: "queued",
      progress: 0,
      stage: null,
      errorMessage: null,
      isLoading: false,
    },
    chooseFiles: vi.fn(),
    removeFile: vi.fn(),
    openUpload: vi.fn(),
    openUploadBatch: vi.fn(),
    cancelUpload: vi.fn(),
    submitUpload: vi.fn(),
    submitFileServiceUpload,
    noteFileRun: vi.fn(),
    startOver,
    ...wizardOverrides,
  }),
}));

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: false } },
});

function dialogTree() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <UploadDatasetDialog />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

function renderDialog() {
  return render(dialogTree());
}

const SOURCES = [
  { id: "files", name: "Main files", query_fields: ["item_id"] },
  { id: "archive", name: "Archive", query_fields: ["item_id"] },
];

function stubSources(sources = SOURCES) {
  server.use(
    http.get("/api/ingestion/file-services", () =>
      HttpResponse.json({ sources }),
    ),
  );
}

async function openFileServiceForm() {
  stubSources();
  renderDialog();
  fireEvent.click(screen.getByRole("button", { name: copy.datasets.upload }));
  fireEvent.click(
    screen.getByRole("button", { name: new RegExp(copy.upload.apiUpload) }),
  );
  fireEvent.click(await screen.findByRole("button", { name: "Main files" }));
}

function layerMetadata(name: string, count: number, group: number) {
  return {
    layer_name: name,
    layer_features_count: count,
    spatial_reference_name: "WGS 84",
    geometry_type: name === "roads" ? "line" : "point",
    exist_layer: null,
    group_id: group,
  };
}

function fileMetadata(
  fileId: string,
  fileName: string,
  layers: ReturnType<typeof layerMetadata>[],
) {
  return {
    file_id: fileId,
    file_name: fileName,
    file_path: null,
    file_md5: null,
    extension: "gdb",
    record_collection_time: null,
    create_date: null,
    last_modified_date: null,
    file_features_count: layers.reduce(
      (sum, l) => sum + l.layer_features_count,
      0,
    ),
    layers,
  };
}

describe("UploadDatasetDialog", () => {
  afterEach(() => {
    cleanup();
    wizardOverrides = {};
    startOver.mockReset();
    submitFileServiceUpload.mockReset();
    queryClient.clear();
    searchParamsState.delete("uploadId");
    searchParamsState.delete("uploadIds");
  });

  it("opens on the mode chooser from the datasets upload button", () => {
    renderDialog();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: copy.datasets.upload }));

    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByRole("dialog").className).toContain(
      "h-[min(40rem,calc(100vh-4rem))]",
    );
    expect(screen.getByRole("dialog").className).toContain("sm:max-w-2xl");
    expect(
      screen.getByRole("heading", { name: copy.upload.title }),
    ).toBeInTheDocument();
    expect(screen.getByText(copy.upload.chooseModeHint)).toBeInTheDocument();
    expect(
      screen.getByRole("button", {
        name: new RegExp(copy.upload.manualUpload),
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: new RegExp(copy.upload.apiUpload) }),
    ).toBeInTheDocument();
    expect(screen.queryByText(copy.upload.dropHint)).not.toBeInTheDocument();
  });

  it("opens the manual upload step from the chooser", () => {
    renderDialog();
    fireEvent.click(screen.getByRole("button", { name: copy.datasets.upload }));
    fireEvent.click(
      screen.getByRole("button", {
        name: new RegExp(copy.upload.manualUpload),
      }),
    );

    expect(screen.getByText(copy.upload.dropHint)).toBeInTheDocument();
    expect(screen.getByText(copy.upload.catalog)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: copy.upload.back }),
    ).toBeInTheDocument();
  });

  it("lists the configured API sources and opens the form of the chosen one", async () => {
    stubSources();
    renderDialog();
    fireEvent.click(screen.getByRole("button", { name: copy.datasets.upload }));
    fireEvent.click(
      screen.getByRole("button", { name: new RegExp(copy.upload.apiUpload) }),
    );

    expect(screen.getByText(copy.upload.apiSourcesTitle)).toBeInTheDocument();
    expect(
      await screen.findByRole("button", { name: "Archive" }),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Main files" }));

    expect(await screen.findByText(copy.upload.catalog)).toBeInTheDocument();
    expect(screen.getByText("Main files")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: copy.upload.apiShowFiles }),
    ).toBeDisabled();
  });

  it("says so when no source is configured", async () => {
    stubSources([]);
    renderDialog();
    fireEvent.click(screen.getByRole("button", { name: copy.datasets.upload }));
    fireEvent.click(
      screen.getByRole("button", { name: new RegExp(copy.upload.apiUpload) }),
    );

    expect(
      await screen.findByText(copy.upload.apiSourcesEmpty),
    ).toBeInTheDocument();
  });

  it("explains when the sources cannot be loaded", async () => {
    server.use(
      http.get("/api/ingestion/file-services", () =>
        HttpResponse.json(
          { type: "about:blank", title: "Error", status: 500, detail: "x" },
          {
            status: 500,
            headers: { "content-type": "application/problem+json" },
          },
        ),
      ),
    );
    renderDialog();
    fireEvent.click(screen.getByRole("button", { name: copy.datasets.upload }));
    fireEvent.click(
      screen.getByRole("button", { name: new RegExp(copy.upload.apiUpload) }),
    );

    expect(
      await screen.findByText(copy.upload.apiSourcesFailed),
    ).toBeInTheDocument();
  });

  it("lists an item's files grouped, then imports the checked layers as units", async () => {
    const requests: unknown[] = [];
    server.use(
      http.post(
        "/api/ingestion/file-services/:sourceId/metadata",
        async ({ request, params }) => {
          requests.push({ params, body: await request.json() });
          return HttpResponse.json({
            success: true,
            layers: [
              {
                item_id: "ITEM-1001",
                files: [
                  fileMetadata("city", "City", [
                    layerMetadata("poles", 2000, 1),
                    layerMetadata("roads", 800, 2),
                  ]),
                  fileMetadata("water", "Water", [
                    layerMetadata("poles", 300, 1),
                  ]),
                ],
              },
            ],
          });
        },
      ),
    );
    await openFileServiceForm();

    const showFiles = screen.getByRole("button", {
      name: copy.upload.apiShowFiles,
    });
    expect(showFiles).toBeDisabled();
    fireEvent.change(
      screen.getByRole("textbox", { name: copy.upload.apiItemId }),
      {
        target: { value: "  ITEM-1001 " },
      },
    );
    expect(showFiles).toBeDisabled();
    fireEvent.change(
      screen.getByRole("combobox", { name: copy.upload.catalog }),
      { target: { value: "CAT-1" } },
    );
    expect(
      screen.queryByRole("region", { name: copy.upload.apiFilesTitle }),
    ).not.toBeInTheDocument();
    fireEvent.click(showFiles);

    const waterPoles = await screen.findByRole("checkbox", {
      name: "Water / poles",
    });
    expect(requests).toEqual([
      { params: { sourceId: "files" }, body: { item_id: ["ITEM-1001"] } },
    ]);
    expect(screen.getByText("City")).toBeInTheDocument();
    expect(screen.getAllByText(`${copy.upload.apiGroup} 1`)).toHaveLength(2);
    expect(screen.getByText(`${copy.upload.apiGroup} 2`)).toBeInTheDocument();
    expect(
      screen.getByText(
        `${new Intl.NumberFormat("he-IL").format(2000)} ${copy.upload.apiEntities}`,
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(copy.standard.editor.geometryTypes.line),
    ).toBeInTheDocument();
    expect(
      screen.getAllByText(`${copy.upload.apiSpatialReference} WGS 84`),
    ).toHaveLength(3);
    const importButton = screen.getByRole("button", {
      name: `${copy.upload.apiImportLayers} (0)`,
    });
    expect(importButton).toBeDisabled();

    fireEvent.click(waterPoles);
    fireEvent.click(screen.getByRole("checkbox", { name: "City / poles" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "City / roads" }));
    expect(
      screen.getByRole("button", {
        name: `${copy.upload.apiImportLayers} (3)`,
      }),
    ).toBeEnabled();

    fireEvent.click(
      screen.getByRole("checkbox", { name: copy.upload.apiUniteLayers }),
    );
    const united = screen.getByRole("button", {
      name: `${copy.upload.apiImportLayers} (2)`,
    });
    expect(united).toBeEnabled();
    fireEvent.click(united);

    expect(submitFileServiceUpload).toHaveBeenCalledWith({
      sourceId: "files",
      catalogId: "CAT-1",
      queryField: "item_id",
      queryValue: "ITEM-1001",
      uniteLayers: true,
      layers: [
        {
          fileId: "city",
          layerName: "poles",
          groupId: 1,
          fileFeaturesCount: 2800,
          label: "City / poles",
        },
        {
          fileId: "city",
          layerName: "roads",
          groupId: 2,
          fileFeaturesCount: 2800,
          label: "City / roads",
        },
        {
          fileId: "water",
          layerName: "poles",
          groupId: 1,
          fileFeaturesCount: 300,
          label: "Water / poles",
        },
      ],
    });
    expect(screen.getByText(copy.upload.dropHint)).toBeInTheDocument();
  });

  it("searches by the identifier chosen for the source", async () => {
    const requests: unknown[] = [];
    server.use(
      http.post(
        "/api/ingestion/file-services/:sourceId/metadata",
        async ({ request }) => {
          requests.push(await request.json());
          return HttpResponse.json({ success: true, layers: [] });
        },
      ),
    );
    stubSources([
      {
        id: "files",
        name: "Main files",
        query_fields: ["item_id", "file_id"],
      },
    ]);
    renderDialog();
    fireEvent.click(screen.getByRole("button", { name: copy.datasets.upload }));
    fireEvent.click(
      screen.getByRole("button", { name: new RegExp(copy.upload.apiUpload) }),
    );
    fireEvent.click(await screen.findByRole("button", { name: "Main files" }));

    fireEvent.change(
      screen.getByRole("combobox", { name: copy.upload.apiQueryField }),
      { target: { value: "file_id" } },
    );
    fireEvent.change(
      screen.getByRole("textbox", {
        name: copy.upload.apiQueryFields.file_id,
      }),
      { target: { value: "FILE-9" } },
    );
    fireEvent.change(
      screen.getByRole("combobox", { name: copy.upload.catalog }),
      { target: { value: "CAT-1" } },
    );
    fireEvent.click(
      screen.getByRole("button", { name: copy.upload.apiShowFiles }),
    );

    expect(await screen.findByText(copy.upload.apiNoFiles)).toBeInTheDocument();
    expect(requests).toEqual([{ file_id: ["FILE-9"] }]);
  });

  it("says when the item has no files", async () => {
    server.use(
      http.post("/api/ingestion/file-services/:sourceId/metadata", () =>
        HttpResponse.json({ success: true, layers: [] }),
      ),
    );
    await openFileServiceForm();
    fireEvent.change(
      screen.getByRole("textbox", { name: copy.upload.apiItemId }),
      {
        target: { value: "NOPE" },
      },
    );
    fireEvent.change(
      screen.getByRole("combobox", { name: copy.upload.catalog }),
      { target: { value: "CAT-1" } },
    );
    fireEvent.click(
      screen.getByRole("button", { name: copy.upload.apiShowFiles }),
    );

    expect(await screen.findByText(copy.upload.apiNoFiles)).toBeInTheDocument();
  });

  it.each([
    {
      when: "the credentials are rejected",
      status: 503,
      detail: "File service rejected the credentials",
      message: copy.upload.fileServiceRejected,
    },
    {
      when: "the service is unknown",
      status: 404,
      detail: "Unknown file-upload source: files",
      message: copy.upload.fileServiceNotConfigured,
    },
  ])("explains when $when", async ({ status, detail, message }) => {
    server.use(
      http.post("/api/ingestion/file-services/:sourceId/metadata", () =>
        HttpResponse.json(
          { type: "about:blank", title: "Error", status, detail },
          {
            status,
            headers: { "content-type": "application/problem+json" },
          },
        ),
      ),
    );
    await openFileServiceForm();
    fireEvent.change(
      screen.getByRole("textbox", { name: copy.upload.apiItemId }),
      {
        target: { value: "ITEM-404" },
      },
    );
    fireEvent.change(
      screen.getByRole("combobox", { name: copy.upload.catalog }),
      { target: { value: "CAT-1" } },
    );
    fireEvent.click(
      screen.getByRole("button", { name: copy.upload.apiShowFiles }),
    );

    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(
      screen.getByRole("button", {
        name: `${copy.upload.apiImportLayers} (0)`,
      }),
    ).toBeDisabled();
  });

  it("opens on its own when the datasets URL has a batch to resume", () => {
    searchParamsState.set("uploadIds", "UPL-1,UPL-2");
    wizardOverrides = { isHydrating: true, isBusy: true };
    renderDialog();

    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByText(copy.upload.resumeLoading)).toBeInTheDocument();
  });

  it("opens on its own when the datasets URL has an upload to resume", () => {
    searchParamsState.set("uploadId", "UPL-1");
    wizardOverrides = { isHydrating: true, isBusy: true };
    renderDialog();

    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByText(copy.upload.resumeLoading)).toBeInTheDocument();
    expect(
      screen.queryByText(copy.upload.chooseModeHint),
    ).not.toBeInTheDocument();
    expect(screen.queryByText(copy.upload.dropHint)).not.toBeInTheDocument();
  });

  it("resets the upload when the dialog closes while idle", () => {
    renderDialog();
    fireEvent.click(screen.getByRole("button", { name: copy.datasets.upload }));
    fireEvent.click(screen.getByRole("button", { name: "Close" }));

    expect(startOver).toHaveBeenCalledOnce();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("closes the dialog after a finished import", () => {
    wizardOverrides = { dismissGeneration: 0 };
    const { rerender } = renderDialog();
    fireEvent.click(screen.getByRole("button", { name: copy.datasets.upload }));
    fireEvent.click(
      screen.getByRole("button", {
        name: new RegExp(copy.upload.manualUpload),
      }),
    );
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByText(copy.upload.dropHint)).toBeInTheDocument();

    wizardOverrides = { dismissGeneration: 1 };
    rerender(dialogTree());

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("keeps the dialog open while an import is running", () => {
    searchParamsState.set("uploadId", "UPL-1");
    wizardOverrides = { uploadPhase: "importing", isBusy: true };
    renderDialog();

    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });

    expect(startOver).not.toHaveBeenCalled();
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Close" }),
    ).not.toBeInTheDocument();
  });
});
