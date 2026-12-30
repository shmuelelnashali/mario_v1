"use client";

import { CheckIcon } from "lucide-react";

import type { CatalogViewsInitialData } from "../model/catalog-views-initial-data";
import { useSelectedView } from "../model/use-selected-view";
import { ViewDetails } from "./view-details";
import { useCatalog } from "@/entities/catalog";
import { canCreateCatalog, useMe } from "@/entities/session";
import {
  StandardApiError,
  standardErrorMessage,
  useCatalogViews,
  type CatalogView,
} from "@/entities/standard";
import { ViewWriteActions } from "@/features/manage-catalog-views";
import { problemTraceId } from "@/shared/api";
import { copy } from "@/shared/copy";
import { EmptyState } from "@/shared/ui/empty-state";
import { ErrorState } from "@/shared/ui/error-state";
import { Skeleton } from "@/shared/ui/skeleton";

const viewsCopy = copy.catalogs.views;

type CatalogViewsContentProps = {
  catalogId: string;
  initialData?: CatalogViewsInitialData;
};

export function CatalogViewsContent({
  catalogId,
  initialData,
}: CatalogViewsContentProps) {
  const { data: me } = useMe();
  const { data: catalog } = useCatalog(catalogId);
  const views = useCatalogViews(catalogId, {
    initialData: initialData?.views,
  });
  const canWrite = Boolean(catalog?.is_active) && canCreateCatalog(me);

  if (views.isPending) {
    return <Skeleton className="h-64 w-full" />;
  }

  if (views.data === undefined) {
    return (
      <ErrorState
        description={
          views.error instanceof StandardApiError
            ? standardErrorMessage(views.error)
            : viewsCopy.loadError
        }
        onRetry={() => {
          void views.refetch();
        }}
        title={viewsCopy.loadError}
        traceId={problemTraceId(views.error)}
      />
    );
  }

  return (
    <ViewsLoaded
      canWrite={canWrite}
      catalogId={catalogId}
      initialData={initialData}
      views={views.data}
    />
  );
}

function ViewsLoaded({
  views,
  canWrite,
  catalogId,
  initialData,
}: {
  views: CatalogView[];
  canWrite: boolean;
  catalogId: string;
  initialData?: CatalogViewsInitialData;
}) {
  const { selected, selectView, clearSelection } = useSelectedView(views);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">{viewsCopy.title}</h1>
          <p className="text-muted-foreground text-sm">
            {viewsCopy.description}
          </p>
        </div>
        {canWrite ? (
          <ViewWriteActions
            catalogId={catalogId}
            existingNames={views.map((view) => view.name)}
            onSaved={selectView}
            onViewRemoved={clearSelection}
            selectedView={selected}
          />
        ) : null}
      </div>
      {views.length === 0 ? (
        <EmptyState title={viewsCopy.empty} />
      ) : (
        <div className="flex flex-col gap-4 xl:flex-row xl:items-start">
          <ViewsList
            onSelect={selectView}
            selectedId={selected?.id ?? null}
            views={views}
          />
          {selected ? (
            <ViewDetails
              initialData={initialData}
              key={selected.id}
              view={selected}
            />
          ) : null}
        </div>
      )}
    </div>
  );
}

function ViewsList({
  views,
  selectedId,
  onSelect,
}: {
  views: CatalogView[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  return (
    <ul
      aria-label={viewsCopy.listAria}
      className="flex flex-col gap-1 xl:w-80 xl:shrink-0"
    >
      {views.map((view) => {
        const isSelected = view.id === selectedId;
        return (
          <li key={view.id}>
            <button
              aria-pressed={isSelected}
              className="hover:bg-muted focus-visible:ring-ring aria-pressed:border-primary aria-pressed:bg-muted flex w-full items-center justify-between gap-2 rounded-lg border px-3 py-2 text-start text-sm outline-hidden focus-visible:ring-2 aria-pressed:font-semibold"
              onClick={() => onSelect(view.id)}
              type="button"
            >
              <span className="min-w-0 break-words">
                <bdi>{view.latest_version.alias}</bdi>
                {" - "}
                <bdi dir="ltr">{view.name}</bdi>
              </span>
              {isSelected ? (
                <CheckIcon aria-hidden className="size-4 shrink-0" />
              ) : null}
            </button>
          </li>
        );
      })}
    </ul>
  );
}
