"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

import {
  CATALOG_TABS,
  catalogTabHref,
  resolveCatalogTab,
} from "../lib/catalog-tabs";
import {
  CatalogsApiError,
  catalogsErrorMessage,
  useCatalog,
  type Catalog,
} from "@/entities/catalog";
import { copy } from "@/shared/copy";
import { Button } from "@/shared/ui/button";
import { ErrorState } from "@/shared/ui/error-state";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/shared/ui/tabs";

type CatalogShellProps = {
  catalogId: string;
  children: ReactNode;
  initialData?: Catalog;
};

export function CatalogShell({
  catalogId,
  children,
  initialData,
}: CatalogShellProps) {
  const pathname = usePathname();
  const {
    data: catalog,
    error,
    isPending,
    refetch,
  } = useCatalog(catalogId, {
    initialData,
  });
  const activeTab = resolveCatalogTab(pathname, catalogId);

  // While the catalog loads, the tabs and the active page still render (each page shows its own
  // loading state), so the route segment is part of the static shell and navigation stays instant.
  if (!isPending && (error || !catalog)) {
    const isNotFound =
      error instanceof CatalogsApiError && error.status === 404;
    return (
      <div className="w-full px-6 py-8">
        {isNotFound ? (
          <ErrorState
            action={
              <Button asChild variant="outline">
                <Link href="/">{copy.common.backHome}</Link>
              </Button>
            }
            description={copy.catalogs.shell.notFoundDescription}
            title={copy.catalogs.shell.notFoundTitle}
          />
        ) : (
          <ErrorState
            description={catalogsErrorMessage(error)}
            onRetry={() => void refetch()}
            title={copy.catalogs.shell.loadError}
            traceId={
              error instanceof CatalogsApiError ? error.traceId : undefined
            }
          />
        )}
      </div>
    );
  }

  return (
    <div className="flex w-full flex-col">
      {/* Tabs are route-based: each trigger is a link, the active one follows the URL. */}
      <Tabs value={activeTab} className="gap-0">
        <div className="border-b px-6">
          <TabsList variant="line" aria-label={copy.catalogs.tabsLabel}>
            {CATALOG_TABS.map((tab) => (
              <TabsTrigger asChild key={tab.id} value={tab.id}>
                <Link href={catalogTabHref(catalogId, tab)}>{tab.label}</Link>
              </TabsTrigger>
            ))}
          </TabsList>
        </div>
        <TabsContent value={activeTab} className="w-full px-6 py-6 text-base">
          {children}
        </TabsContent>
      </Tabs>
    </div>
  );
}
