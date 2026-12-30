import { Suspense } from "react";

import { CatalogTablesContent } from "./catalog-tables-content";
import { listCatalogTablesForPage } from "@/modules/catalog/public";
import { Skeleton } from "@/shared/ui/skeleton";

type CatalogTablesPageProps = {
  params: Promise<{ catalogId: string }>;
};

/** Awaits `params` inside Suspense so the route can render its fallback instantly. */
async function CatalogTablesByParams({ params }: CatalogTablesPageProps) {
  const { catalogId } = await params;
  const tables = await listCatalogTablesForPage(catalogId);
  return (
    <CatalogTablesContent
      catalogId={catalogId}
      initialData={tables ? { items: tables } : undefined}
    />
  );
}

export function CatalogTablesPage({ params }: CatalogTablesPageProps) {
  return (
    <Suspense fallback={<Skeleton className="h-40 w-full" />}>
      <CatalogTablesByParams params={params} />
    </Suspense>
  );
}
