import { Suspense } from "react";

import { CatalogDetailsContent } from "./catalog-details-content";
import { getCatalogForPage } from "@/modules/catalog/public";
import { Skeleton } from "@/shared/ui/skeleton";

type CatalogDetailsPageProps = {
  params: Promise<{ catalogId: string }>;
};

/** Awaits `params` inside Suspense so the route can render its fallback instantly. */
async function CatalogDetailsByParams({ params }: CatalogDetailsPageProps) {
  const { catalogId } = await params;
  const catalog = await getCatalogForPage(catalogId);
  return (
    <CatalogDetailsContent
      catalogId={catalogId}
      initialData={catalog ?? undefined}
    />
  );
}

export function CatalogDetailsPage({ params }: CatalogDetailsPageProps) {
  return (
    <Suspense fallback={<Skeleton className="h-40 w-full" />}>
      <CatalogDetailsByParams params={params} />
    </Suspense>
  );
}
