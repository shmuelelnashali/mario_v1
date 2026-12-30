"use client";

import { useViewQuerySources } from "../model/use-view-query-sources";
import { ViewQueryEditor } from "./view-query-editor";
import { ViewQueryForm } from "./view-query-form";
import { useIsCatalogViewWriting, type CatalogView } from "@/entities/standard";
import { problemTraceId } from "@/shared/api";
import { copy } from "@/shared/copy";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/shared/ui/dialog";
import { ErrorState } from "@/shared/ui/error-state";
import { Skeleton } from "@/shared/ui/skeleton";

const formCopy = copy.catalogs.views.form;

type ViewQueryFormDialogProps = {
  catalogId: string;
  view?: CatalogView;
  existingNames: readonly string[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved: (viewId: string) => void;
};

export function ViewQueryFormDialog({
  catalogId,
  view,
  existingNames,
  open,
  onOpenChange,
  onSaved,
}: ViewQueryFormDialogProps) {
  const isWriting = useIsCatalogViewWriting(catalogId);
  return (
    <Dialog
      onOpenChange={(next) => {
        if (!isWriting) {
          onOpenChange(next);
        }
      }}
      open={open}
    >
      <DialogContent
        className="max-h-dialog overflow-y-auto sm:max-w-3xl"
        showCloseButton={!isWriting}
      >
        <DialogHeader>
          <DialogTitle>
            {view ? formCopy.editTitle : formCopy.createTitle}
          </DialogTitle>
          <DialogDescription>
            {view ? formCopy.editDescription : formCopy.createDescription}
          </DialogDescription>
        </DialogHeader>
        {open ? (
          <ViewQueryFormLoader
            catalogId={catalogId}
            existingNames={existingNames}
            onDone={() => onOpenChange(false)}
            onSaved={(viewId) => {
              onOpenChange(false);
              onSaved(viewId);
            }}
            view={view}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function ViewQueryFormLoader({
  catalogId,
  view,
  existingNames,
  onDone,
  onSaved,
}: {
  catalogId: string;
  view?: CatalogView;
  existingNames: readonly string[];
  onDone: () => void;
  onSaved: (viewId: string) => void;
}) {
  const sources = useViewQuerySources({ catalogId, viewId: view?.id });

  if (sources.isLoading) {
    return (
      <div className="flex flex-col gap-2">
        <p className="text-muted-foreground text-sm">{formCopy.loading}</p>
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }
  if (sources.failure) {
    return (
      <ErrorState
        onRetry={sources.retry}
        title={formCopy.loadError}
        traceId={problemTraceId(sources.failure.error)}
      />
    );
  }

  const formProps = {
    catalogId,
    definitions: sources.definitions,
    existingNames,
    onDone,
    onSaved,
    tableFields: sources.tableFields,
    tables: sources.tables,
  };
  return view ? (
    <ViewQueryEditor {...formProps} versions={sources.versions} view={view} />
  ) : (
    <ViewQueryForm {...formProps} />
  );
}
