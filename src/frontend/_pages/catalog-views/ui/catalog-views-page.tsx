import { Suspense } from "react";

import type { CatalogViewsInitialData } from "../model/catalog-views-initial-data";
import { CatalogViewsContent } from "./catalog-views-content";
import { listCatalogTablesForPage } from "@/modules/catalog/public";
import { getCatalogViewsForPage } from "@/modules/standards/public";
import { Skeleton } from "@/shared/ui/skeleton";

type CatalogViewsPageProps = {
  params: Promise<{ catalogId: string }>;
};

async function loadInitialData(
  catalogId: string,
): Promise<CatalogViewsInitialData | undefined> {
  const [data, tables] = await Promise.all([
    getCatalogViewsForPage(catalogId),
    listCatalogTablesForPage(catalogId, { includeArchived: true }),
  ]);
  if (!data || !tables) {
    return undefined;
  }
  return {
    views: { items: data.views },
    tables: { items: tables },
    tableFields: { items: data.tableFields },
    definitions: { items: data.definitions },
  };
}

/** Awaits `params` inside Suspense so the route can render its fallback instantly. */
async function CatalogViewsByParams({ params }: CatalogViewsPageProps) {
  const { catalogId } = await params;
  const initialData = await loadInitialData(catalogId);
  return (
    <CatalogViewsContent catalogId={catalogId} initialData={initialData} />
  );
}

export function CatalogViewsPage({ params }: CatalogViewsPageProps) {
  return (
    <Suspense fallback={<Skeleton className="h-64 w-full" />}>
      <CatalogViewsByParams params={params} />
    </Suspense>
  );
}
