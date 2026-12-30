"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { useCatalogs } from "@/entities/catalog";
import { useRunProgress } from "@/entities/run";
import { copy } from "@/shared/copy";

import {
  createUploadBatch,
  discardUpload,
  fetchUpload,
} from "../api/ingestion";
import { runInBatches } from "../lib/run-in-batches";
import {
  fileServiceBatchItem,
  startFileServiceBatch,
} from "./file-service-batch-item";
import { planUploadUnits } from "./file-service-layer-selection";
import { importUploadedFile } from "./import-uploaded-file";
import type { FileServiceUploadRequest } from "./types";
import { uploadBatchItem } from "./upload-batch-item";
import {
  batchRestorePhase,
  firstCompletedDatasetId,
  restoreUploadBatch,
} from "./restore-upload-batch";
import {
  createFileServiceBatchItem,
  createUploadBatchItems,
  IMPORT_BATCH_LIMIT,
  INSPECT_BATCH_LIMIT,
  parseUploadIdsParam,
  UPLOAD_BATCH_LIMIT,
  uploadIdsParam,
  type UploadBatchItem,
} from "./upload-batch";
import {
  liveRowsPatch,
  presentUploadBatch,
  selectedInspected,
  supportedPending,
} from "./upload-batch-present";
import {
  importFailureMessage,
  isInFlightImport,
  isUploadAbortError,
  submitFailureMessage,
} from "./upload-errors";
import { layerKeyFromStage } from "./upload-progress";
import type { UploadProgressLayer } from "./upload-progress";
import {
  mergeLiveImportedRows,
  progressLayersFromResume,
} from "./upload-progress";
import type { UploadBusyPhase, UploadErrorKind } from "./wizard";

export function shouldDismissRestoredImport(input: {
  previous: string | null;
  status: string;
  datasetId: string | null;
  uploadPhase: string;
  pathname: string;
}): boolean {
  return (
    input.previous === "completed" &&
    input.status === "completed" &&
    Boolean(input.datasetId) &&
    input.uploadPhase === "importing" &&
    input.pathname === "/datasets"
  );
}

function patchItem(
  items: UploadBatchItem[],
  id: string,
  patch: Partial<UploadBatchItem>,
): UploadBatchItem[] {
  return items.map((item) => (item.id === id ? { ...item, ...patch } : item));
}

function inspectedUploadCount(items: readonly UploadBatchItem[]): number {
  return items.filter((item) => item.status === "inspected").length;
}

function firstItemError(items: readonly UploadBatchItem[]): string | null {
  return items.find((item) => item.error)?.error ?? null;
}

export function useUploadDatasetWizard() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const resumeAttempted = useRef(false);

  const [files, setFiles] = useState<UploadBatchItem[]>([]);
  const [catalogId, setCatalogId] = useState("");
  const [uploadId, setUploadIdState] = useState<string | null>(null);
  const [datasetId, setDatasetId] = useState<string | null>(null);
  const [runId, setRunId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [uploadErrorKind, setUploadErrorKind] = useState<UploadErrorKind>(null);
  const [isBusy, setIsBusy] = useState(false);
  const [uploadPhase, setUploadPhase] = useState<UploadBusyPhase>("idle");
  const [progressLayers, setProgressLayers] = useState<UploadProgressLayer[]>(
    [],
  );
  const [liveImportedRows, setLiveImportedRows] = useState<
    Record<string, number>
  >({});
  const uploadAbortRef = useRef<AbortController | null>(null);
  const filesRef = useRef(files);
  filesRef.current = files;

  function updateFiles(
    updater: (current: UploadBatchItem[]) => UploadBatchItem[],
  ) {
    const next = updater(filesRef.current);
    filesRef.current = next;
    setFiles(next);
  }
  const observedRunStatus = useRef<string | null>(null);
  const [dismissGeneration, setDismissGeneration] = useState(0);
  const [isHydrating, setIsHydrating] = useState(() =>
    Boolean(searchParams.get("uploadId") || searchParams.get("uploadIds")),
  );

  const catalogsQuery = useCatalogs();
  const runProgress = useRunProgress(runId);
  const reportedLayer = layerKeyFromStage(runProgress.stage);
  const reportedRows = runProgress.importedRows;
  const livePatch = liveRowsPatch(
    reportedLayer,
    reportedRows,
    liveImportedRows,
  );
  if (livePatch) {
    setLiveImportedRows(livePatch);
  }

  const presented = presentUploadBatch({
    runId,
    runStatus: runProgress.status,
    runError: runProgress.errorMessage,
    uploadPhase,
    uploadErrorKind,
    error,
    files,
    catalogId,
    isBusy,
  });

  function replaceQuery(mutate: (params: URLSearchParams) => void) {
    const params = new URLSearchParams(searchParams.toString());
    mutate(params);
    const query = params.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, {
      scroll: false,
    });
  }

  function syncUploadIdToUrl(nextUploadId: string | null) {
    replaceQuery((params) => {
      params.delete("uploadIds");
      if (nextUploadId) {
        params.set("uploadId", nextUploadId);
      } else {
        params.delete("uploadId");
      }
    });
  }

  function syncUploadIdsToUrl(items: readonly UploadBatchItem[]) {
    const ids = uploadIdsParam(items);
    replaceQuery((params) => {
      params.delete("uploadId");
      if (ids) {
        params.set("uploadIds", ids);
      } else {
        params.delete("uploadIds");
      }
    });
  }

  function clearClientState() {
    updateFiles(() => []);
    setCatalogId("");
    setUploadIdState(null);
    setDatasetId(null);
    setRunId(null);
    setError(null);
    setUploadErrorKind(null);
    setIsBusy(false);
    setUploadPhase("idle");
    setProgressLayers([]);
    setLiveImportedRows({});
    setIsHydrating(false);
    resumeAttempted.current = false;
  }

  function resetClientState() {
    clearClientState();
    replaceQuery((params) => {
      params.delete("uploadId");
      params.delete("uploadIds");
    });
  }

  function finishSuccessfulImport(dataset: string) {
    clearClientState();
    setDismissGeneration((current) => current + 1);
    router.replace(`/datasets/${dataset}`);
  }

  function cancelUpload() {
    uploadAbortRef.current?.abort();
  }

  function chooseFiles(nextFiles: File[]) {
    if (nextFiles.length === 0) {
      return;
    }
    updateFiles((current) => [
      ...current,
      ...createUploadBatchItems(nextFiles),
    ]);
    setError(null);
    setUploadErrorKind(null);
  }

  function removeFile(id: string) {
    const item = filesRef.current.find((entry) => entry.id === id);
    if (!item) {
      return;
    }
    updateFiles((current) => current.filter((entry) => entry.id !== id));
    if (item.uploadId) {
      void discardUpload(item.uploadId).catch(() => {});
    }
  }

  async function discardUploads(items: readonly UploadBatchItem[]) {
    await Promise.all(
      items
        .map((item) => item.uploadId)
        .filter((id): id is string => Boolean(id))
        .map(async (id) => {
          try {
            await discardUpload(id);
          } catch {}
        }),
    );
  }

  async function openUpload(nextUploadId: string): Promise<void> {
    setIsHydrating(true);
    setIsBusy(true);
    setError(null);
    resumeAttempted.current = true;
    try {
      const resume = await fetchUpload(nextUploadId);
      if (resume.status === "completed" && resume.dataset_id) {
        router.replace(`/datasets/${resume.dataset_id}`);
        return;
      }
      if (isInFlightImport(resume.status) && resume.run_id) {
        setUploadIdState(resume.upload_id);
        setDatasetId(resume.dataset_id);
        setRunId(resume.run_id);
        setProgressLayers(progressLayersFromResume(resume.layers));
        setUploadPhase(resume.status === "failed" ? "idle" : "importing");
        if (resume.status === "failed") {
          setUploadErrorKind("import");
        }
        syncUploadIdToUrl(resume.upload_id);
        return;
      }
      syncUploadIdToUrl(null);
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : copy.upload.resumeFailed,
      );
      syncUploadIdToUrl(null);
      setUploadIdState(null);
      resumeAttempted.current = false;
    } finally {
      setIsBusy(false);
      setIsHydrating(false);
    }
  }

  async function openUploadBatch(uploadIds: string[]): Promise<void> {
    setIsHydrating(true);
    setIsBusy(true);
    setError(null);
    resumeAttempted.current = true;
    try {
      const restored = await restoreUploadBatch(uploadIds);
      const phase = batchRestorePhase(restored);
      if (phase === "completed") {
        const dataset = firstCompletedDatasetId(restored);
        if (dataset) {
          router.replace(`/datasets/${dataset}`);
          return;
        }
      }
      if (phase === "idle" || phase === "completed") {
        syncUploadIdsToUrl([]);
        return;
      }
      updateFiles(() => restored);
      setUploadPhase(phase);
      syncUploadIdsToUrl(restored);
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : copy.upload.resumeFailed,
      );
      syncUploadIdsToUrl([]);
      resumeAttempted.current = false;
    } finally {
      setIsBusy(false);
      setIsHydrating(false);
    }
  }

  useEffect(() => {
    const batchIds = parseUploadIdsParam(searchParams.get("uploadIds"));
    const fromUrl = searchParams.get("uploadId");
    if (resumeAttempted.current) {
      return;
    }
    if (batchIds.length > 0) {
      void openUploadBatch(batchIds);
      return;
    }
    if (!fromUrl) {
      return;
    }
    void openUpload(fromUrl);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- intentional one-shot hydrate
  }, [searchParams]);

  useEffect(() => {
    const status = runProgress.status;
    const previous = observedRunStatus.current;
    observedRunStatus.current = status;
    const shouldSkipRedirect = previous === null || previous === status;
    if (
      shouldDismissRestoredImport({
        previous,
        status,
        datasetId,
        uploadPhase,
        pathname,
      })
    ) {
      observedRunStatus.current = null;
      resumeAttempted.current = false;
      resetClientState();
      setDismissGeneration((current) => current + 1);
      return;
    }
    if (shouldSkipRedirect) {
      return;
    }
    if (status === "completed" && datasetId && files.length === 0) {
      router.replace(`/datasets/${datasetId}`);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- resetClientState closes over latest query
  }, [
    runProgress.status,
    datasetId,
    router,
    uploadPhase,
    pathname,
    files.length,
  ]);

  async function submitUpload() {
    const pending = supportedPending(filesRef.current);
    if (!catalogId || pending.length === 0 || isBusy) {
      if (filesRef.current.some((item) => !item.supported)) {
        setError(copy.upload.unsupportedExtension);
        setUploadErrorKind("upload");
      }
      return;
    }

    const controller = new AbortController();
    uploadAbortRef.current = controller;
    setIsBusy(true);
    setUploadPhase("uploading");
    setError(null);
    setUploadErrorKind(null);
    try {
      const batch = await createUploadBatch(pending[0]?.name);
      await runInBatches(
        pending,
        Math.min(UPLOAD_BATCH_LIMIT, INSPECT_BATCH_LIMIT),
        async (item) => {
          await uploadBatchItem({
            item,
            batchId: batch.batch_id,
            signal: controller.signal,
            patch: (id, patch) => {
              updateFiles((current) => patchItem(current, id, patch));
            },
            onInspecting: () => {
              setUploadPhase("inspecting");
            },
            onUploaded: () => {
              syncUploadIdsToUrl(filesRef.current);
            },
          });
        },
      );
      await finishInspectedBatch(catalogId, controller.signal);
    } catch (caught) {
      handleSubmitFailure(caught);
    } finally {
      if (uploadAbortRef.current === controller) {
        uploadAbortRef.current = null;
      }
      setIsBusy(false);
    }
  }

  async function submitFileServiceUpload(request: FileServiceUploadRequest) {
    if (isBusy || !request.catalogId || request.layers.length === 0) {
      return;
    }
    const items = planUploadUnits(request.layers, request.uniteLayers).map(
      (unit) => createFileServiceBatchItem(unit.label),
    );
    updateFiles(() => items);
    setCatalogId(request.catalogId);

    const controller = new AbortController();
    uploadAbortRef.current = controller;
    setIsBusy(true);
    setUploadPhase("uploading");
    setError(null);
    setUploadErrorKind(null);
    try {
      const patch = (id: string, change: Partial<UploadBatchItem>) => {
        updateFiles((current) => patchItem(current, id, change));
      };
      const started = await startFileServiceBatch({ request, items, patch });
      syncUploadIdsToUrl(filesRef.current);
      await runInBatches(started, UPLOAD_BATCH_LIMIT, async (entry) => {
        await fileServiceBatchItem({
          item: entry.item,
          upload: entry.upload,
          signal: controller.signal,
          patch,
          onInspecting: () => {
            setUploadPhase("inspecting");
          },
        });
      });
      await finishInspectedBatch(request.catalogId, controller.signal);
    } catch (caught) {
      handleSubmitFailure(caught);
    } finally {
      if (uploadAbortRef.current === controller) {
        uploadAbortRef.current = null;
      }
      setIsBusy(false);
    }
  }

  async function finishInspectedBatch(
    nextCatalogId: string,
    signal: AbortSignal,
  ) {
    if (signal.aborted) {
      throw new DOMException("The operation was aborted.", "AbortError");
    }
    const nextFiles = filesRef.current;
    if (inspectedUploadCount(nextFiles) === 0) {
      setUploadPhase("idle");
      setUploadErrorKind("inspect");
      setError(firstItemError(nextFiles) ?? copy.upload.inspectFailed);
      return;
    }
    await importInspectedFiles(nextCatalogId);
  }

  function handleSubmitFailure(caught: unknown) {
    setUploadPhase("idle");
    if (isUploadAbortError(caught)) {
      setUploadErrorKind(null);
      setError(copy.upload.uploadCancelled);
      return;
    }
    setUploadErrorKind("upload");
    setError(submitFailureMessage(caught, null));
  }

  async function importInspectedFiles(nextCatalogId: string) {
    const chosen = selectedInspected(filesRef.current);
    if (!nextCatalogId || chosen.length === 0) {
      return;
    }
    const unselected = filesRef.current.filter(
      (item) => item.uploadId && !item.selected,
    );
    await discardUploads(unselected);
    updateFiles((current) =>
      current.filter((item) => item.selected || !item.uploadId),
    );

    const controller = new AbortController();
    uploadAbortRef.current = controller;
    setUploadPhase("importing");
    setError(null);
    setUploadErrorKind(null);
    try {
      await runInBatches(chosen, IMPORT_BATCH_LIMIT, async (item) => {
        if (!item.uploadId || controller.signal.aborted) {
          return;
        }
        try {
          const started = await importUploadedFile(
            item.uploadId,
            nextCatalogId,
          );
          updateFiles((current) =>
            patchItem(current, item.id, {
              status: "importing",
              datasetId: started.datasetId,
              runId: started.runId,
            }),
          );
        } catch (caught) {
          updateFiles((current) =>
            patchItem(current, item.id, {
              status: "failed",
              error: submitFailureMessage(caught, item.uploadId),
            }),
          );
        }
      });
      const remaining = filesRef.current.filter((item) => item.selected);
      if (!remaining.some((item) => item.status === "importing")) {
        const dataset = firstCompletedDatasetId(remaining);
        if (dataset) {
          finishSuccessfulImport(dataset);
        } else {
          setUploadPhase("idle");
          setUploadErrorKind("import");
          setError(copy.upload.failed);
        }
      }
    } catch (caught) {
      setUploadPhase("idle");
      setUploadErrorKind("import");
      setError(submitFailureMessage(caught, chosen[0]?.uploadId ?? null));
    } finally {
      if (uploadAbortRef.current === controller) {
        uploadAbortRef.current = null;
      }
    }
  }

  function noteFileRun(
    itemId: string,
    status: string,
    errorMessage: string | null,
  ) {
    if (status !== "completed" && status !== "failed") {
      return;
    }
    const next = patchItem(filesRef.current, itemId, {
      status: status === "completed" ? "completed" : "failed",
      error: status === "failed" ? importFailureMessage(errorMessage) : null,
    });
    updateFiles(() => next);
    const selected = next.filter((item) => item.selected);
    const pending = selected.filter(
      (item) => item.status === "importing" || item.status === "inspected",
    );
    if (pending.length > 0) {
      return;
    }
    const dataset = firstCompletedDatasetId(selected);
    if (dataset) {
      finishSuccessfulImport(dataset);
      return;
    }
    setUploadPhase("idle");
    setUploadErrorKind("import");
    setError(copy.upload.failed);
  }

  async function startOver() {
    uploadAbortRef.current?.abort();
    await discardUploads(filesRef.current);
    if (uploadId) {
      try {
        await discardUpload(uploadId);
      } catch {}
    }
    resetClientState();
  }

  const chosenFileName =
    files[0]?.name ??
    (runId ? files.find((item) => item.runId === runId)?.name : null) ??
    null;

  return {
    files,
    chosenFileName,
    catalogId,
    setCatalogId,
    uploadId,
    datasetId,
    runId,
    error: presented.error,
    uploadErrorKind: presented.errorKind,
    isBusy: isBusy || isHydrating,
    isHydrating,
    uploadPhase: presented.phase,
    progressLayers: mergeLiveImportedRows(progressLayers, liveImportedRows),
    canSubmit: presented.canSubmit,
    catalogsQuery,
    runProgress,
    chooseFiles,
    removeFile,
    openUpload,
    openUploadBatch,
    cancelUpload,
    submitUpload,
    submitFileServiceUpload,
    noteFileRun,
    startOver,
    dismissGeneration,
  };
}
