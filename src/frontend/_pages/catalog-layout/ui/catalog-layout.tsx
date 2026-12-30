import { Suspense, type ReactNode } from "react";

import { getCatalogForPage } from "@/modules/catalog/public";
import { CatalogShell, CatalogShellSkeleton } from "@/widgets/catalog-shell";

type CatalogLayoutProps = {
  children: ReactNode;
  params: Promise<{ catalogId: string }>;
};

/** Awaits `params` + DAL below Suspense so the segment never blocks navigation. */
async function CatalogLayoutBody({ children, params }: CatalogLayoutProps) {
  const { catalogId } = await params;
  const catalog = await getCatalogForPage(catalogId);
  return (
    <CatalogShell catalogId={catalogId} initialData={catalog ?? undefined}>
      {children}
    </CatalogShell>
  );
}

export function CatalogLayout({ children, params }: CatalogLayoutProps) {
  return (
    <Suspense fallback={<CatalogShellSkeleton />}>
      <CatalogLayoutBody params={params}>{children}</CatalogLayoutBody>
    </Suspense>
  );
}
