"use client";

import { useState, type ReactNode } from "react";

import { ViewQueryVersionPicker } from "./view-query-version-picker";
import {
  standardErrorMessage,
  unexpectedTraceId,
  useCatalogViewVersions,
  useDeleteCatalogViewVersion,
  type CatalogView,
  type CatalogViewVersion,
} from "@/entities/standard";
import { problemTraceId } from "@/shared/api";
import { copy } from "@/shared/copy";
import { ConfirmDialog } from "@/shared/ui/confirm-dialog";
import { ErrorState } from "@/shared/ui/error-state";
import { Skeleton } from "@/shared/ui/skeleton";

const deleteCopy = copy.catalogs.views.deleteVersion;

type ViewVersionDeleteDialogProps = {
  catalogId: string;
  view: CatalogView;
  onClose: () => void;
  onViewRemoved: () => void;
};

function deleteDescription(name: string, versions: readonly unknown[]) {
  const text =
    versions.length === 1 ? deleteCopy.lastDescription : deleteCopy.description;
  return text.replace("{name}", () => name);
}

/** The warning about removing the VIEW object from SDE waits for the SDE connection. */
export function ViewVersionDeleteDialog({
  catalogId,
  view,
  onClose,
  onViewRemoved,
}: ViewVersionDeleteDialogProps) {
  const history = useCatalogViewVersions({ catalogId, viewId: view.id });
  const remove = useDeleteCatalogViewVersion(catalogId);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  // The cache drops the deleted version before this dialog closes.
  const [submitted, setSubmitted] = useState<CatalogViewVersion[] | null>(null);

  const isLoading = !history.isFetchedAfterMount;
  const loaded = !isLoading && history.isSuccess ? history.data : [];
  const versions = submitted ?? loaded;
  const [newest] = versions;
  // Pinned once shown, so a refresh that drops it cannot move the delete to another version.
  if (selectedId === null && newest) {
    setSelectedId(newest.id);
  }
  const selected = versions.find(
    (version) => version.id === (selectedId ?? newest?.id),
  );

  function confirm(version: CatalogViewVersion) {
    setSubmitted(versions);
    setSelectedId(version.id);
    remove.mutate(
      { viewId: view.id, versionId: version.id },
      {
        onSuccess: () => {
          onClose();
          if (versions.length === 1) {
            onViewRemoved();
          }
        },
        onError: () => setSubmitted(null),
      },
    );
  }

  return (
    <ConfirmDialog
      description={deleteDescription(view.name, versions)}
      errorMessage={remove.error ? standardErrorMessage(remove.error) : null}
      errorTraceId={unexpectedTraceId(remove.error)}
      isConfirmDisabled={!selected}
      isPending={remove.isPending}
      onConfirm={() => selected && confirm(selected)}
      onOpenChange={() => {
        if (!remove.isPending) {
          onClose();
        }
      }}
      open
      title={deleteCopy.title}
    >
      <DeleteDialogBody history={history} isLoading={isLoading}>
        {newest ? (
          <ViewQueryVersionPicker
            isDisabled={remove.isPending}
            onSelect={(version) => setSelectedId(version.id)}
            selectedId={selected?.id ?? null}
            versions={versions}
          />
        ) : null}
      </DeleteDialogBody>
    </ConfirmDialog>
  );
}

function DeleteDialogBody({
  history,
  isLoading,
  children,
}: {
  history: ReturnType<typeof useCatalogViewVersions>;
  isLoading: boolean;
  children: ReactNode;
}) {
  if (isLoading) {
    return <Skeleton className="h-9 w-full" />;
  }
  if (history.isError) {
    return (
      <ErrorState
        className="p-4"
        onRetry={() => {
          void history.refetch();
        }}
        title={deleteCopy.loadError}
        traceId={problemTraceId(history.error)}
      />
    );
  }
  return children;
}
