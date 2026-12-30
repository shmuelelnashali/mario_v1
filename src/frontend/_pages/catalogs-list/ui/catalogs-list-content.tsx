"use client";

import Link from "next/link";
import { useState } from "react";

import {
  CatalogsApiError,
  catalogsErrorMessage,
  useCatalogs,
  type Catalog,
} from "@/entities/catalog";
import { CreateCatalogButton } from "@/features/create-catalog";
import { copy } from "@/shared/copy";
import { Badge } from "@/shared/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/shared/ui/card";
import { EmptyState } from "@/shared/ui/empty-state";
import { ErrorState } from "@/shared/ui/error-state";
import { Skeleton } from "@/shared/ui/skeleton";

type CatalogsListContentProps = {
  initialData?: { items: Catalog[] };
};

function CatalogsListToolbar({
  shouldShowArchived,
  onShowArchivedChange,
}: {
  shouldShowArchived: boolean;
  onShowArchivedChange: (next: boolean) => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <label className="flex items-center gap-2 text-sm">
        <input
          checked={shouldShowArchived}
          onChange={(event) => onShowArchivedChange(event.target.checked)}
          type="checkbox"
        />
        {copy.catalogs.showArchived}
      </label>
      <CreateCatalogButton />
    </div>
  );
}

function CatalogsListGrid({ catalogs }: { catalogs: Catalog[] }) {
  return (
    <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {catalogs.map((catalog) => (
        <li key={catalog.id}>
          <Link
            className="focus-visible:ring-ring block rounded-xl outline-hidden focus-visible:ring-2"
            href={`/catalogs/${catalog.id}`}
          >
            <Card className="hover:bg-muted/50 transition-colors">
              <CardHeader>
                <CardTitle className="flex flex-wrap items-center gap-2">
                  <span>{catalog.display_name}</span>
                  {!catalog.is_active ? (
                    <Badge variant="outline">
                      {copy.catalogs.archivedBadge}
                    </Badge>
                  ) : null}
                </CardTitle>
                <CardDescription>
                  {catalog.description ?? copy.catalogs.list.noDescription}
                </CardDescription>
              </CardHeader>
              <CardContent className="text-muted-foreground text-sm">
                {copy.catalogs.list.tableCount}: {catalog.table_count}
              </CardContent>
            </Card>
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function CatalogsListContent({ initialData }: CatalogsListContentProps) {
  const [shouldShowArchived, setShouldShowArchived] = useState(false);
  const {
    data: catalogs,
    error,
    isPending,
    refetch,
  } = useCatalogs({
    includeArchived: shouldShowArchived,
    initialData: shouldShowArchived ? undefined : initialData,
  });

  let body = null;
  if (isPending) {
    body = (
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Skeleton className="h-32" />
        <Skeleton className="h-32" />
        <Skeleton className="h-32" />
      </div>
    );
  } else if (error) {
    body = (
      <ErrorState
        description={catalogsErrorMessage(error)}
        onRetry={() => void refetch()}
        title={copy.catalogs.list.loadError}
        traceId={error instanceof CatalogsApiError ? error.traceId : undefined}
      />
    );
  } else if (catalogs.length === 0) {
    // The toolbar already carries the create button.
    body = (
      <EmptyState
        description={copy.catalogs.list.emptyDescription}
        title={copy.catalogs.list.empty}
      />
    );
  } else {
    body = <CatalogsListGrid catalogs={catalogs} />;
  }

  return (
    <div className="flex flex-col gap-4">
      <CatalogsListToolbar
        onShowArchivedChange={setShouldShowArchived}
        shouldShowArchived={shouldShowArchived}
      />
      {body}
    </div>
  );
}
