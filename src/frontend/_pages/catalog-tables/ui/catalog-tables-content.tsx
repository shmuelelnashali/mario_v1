"use client";

import { useState } from "react";

import {
  CatalogTableCard,
  CatalogsApiError,
  catalogsErrorMessage,
  useCatalogTables,
  type CatalogTable,
} from "@/entities/catalog";
import {
  AddCatalogTableButton,
  CatalogTableActions,
} from "@/features/manage-catalog-table";
import { copy } from "@/shared/copy";
import { EmptyState } from "@/shared/ui/empty-state";
import { ErrorState } from "@/shared/ui/error-state";
import { Skeleton } from "@/shared/ui/skeleton";

type CatalogTablesContentProps = {
  catalogId: string;
  initialData?: { items: CatalogTable[] };
};

function TablesToolbar({
  catalogId,
  shouldShowArchived,
  onShowArchivedChange,
  shouldShowAdd,
}: {
  catalogId: string;
  shouldShowArchived: boolean;
  onShowArchivedChange: (next: boolean) => void;
  shouldShowAdd: boolean;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <label className="flex items-center gap-2 text-sm">
        <input
          checked={shouldShowArchived}
          onChange={(event) => onShowArchivedChange(event.target.checked)}
          type="checkbox"
        />
        {copy.catalogs.tables.showArchived}
      </label>
      {shouldShowAdd ? <AddCatalogTableButton catalogId={catalogId} /> : null}
    </div>
  );
}

function TablesGrid({
  catalogId,
  tables,
}: {
  catalogId: string;
  tables: CatalogTable[];
}) {
  return (
    <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {tables.map((table) => (
        <li key={table.id}>
          <CatalogTableCard
            actions={
              <CatalogTableActions catalogId={catalogId} table={table} />
            }
            table={table}
          />
        </li>
      ))}
    </ul>
  );
}

export function CatalogTablesContent({
  catalogId,
  initialData,
}: CatalogTablesContentProps) {
  const [shouldShowArchived, setShouldShowArchived] = useState(false);
  const {
    data: tables,
    error,
    isPending,
    refetch,
  } = useCatalogTables(catalogId, {
    includeArchived: shouldShowArchived,
    initialData: shouldShowArchived ? undefined : initialData,
  });

  const shouldShowList = !isPending && !error && tables.length > 0;

  let body = null;
  if (isPending) {
    body = (
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Skeleton className="h-36" />
        <Skeleton className="h-36" />
        <Skeleton className="h-36" />
      </div>
    );
  } else if (error) {
    body = (
      <ErrorState
        description={catalogsErrorMessage(error)}
        onRetry={() => void refetch()}
        title={copy.catalogs.tables.loadError}
        traceId={error instanceof CatalogsApiError ? error.traceId : undefined}
      />
    );
  } else if (tables.length === 0) {
    body = (
      <EmptyState
        action={<AddCatalogTableButton catalogId={catalogId} />}
        description={copy.catalogs.tables.emptyDescription}
        title={copy.catalogs.tables.empty}
      />
    );
  } else {
    body = <TablesGrid catalogId={catalogId} tables={tables} />;
  }

  return (
    <div className="flex flex-col gap-4">
      <TablesToolbar
        catalogId={catalogId}
        onShowArchivedChange={setShouldShowArchived}
        shouldShowAdd={shouldShowList}
        shouldShowArchived={shouldShowArchived}
      />
      {body}
    </div>
  );
}
