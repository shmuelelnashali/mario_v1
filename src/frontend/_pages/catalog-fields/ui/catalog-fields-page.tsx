import { Suspense } from "react";

import { CatalogFieldsContent } from "./catalog-fields-content";
import { Skeleton } from "@/shared/ui/skeleton";

type CatalogFieldsPageProps = {
  params: Promise<{ catalogId: string }>;
};

/** Awaits `params` inside Suspense so the route can render its fallback instantly. */
async function CatalogFieldsByParams({ params }: CatalogFieldsPageProps) {
  const { catalogId } = await params;
  return <CatalogFieldsContent catalogId={catalogId} />;
}

export function CatalogFieldsPage({ params }: CatalogFieldsPageProps) {
  return (
    <Suspense fallback={<Skeleton className="h-64 w-full" />}>
      <CatalogFieldsByParams params={params} />
    </Suspense>
  );
}
