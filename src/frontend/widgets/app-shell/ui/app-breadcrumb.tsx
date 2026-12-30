"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Fragment } from "react";

import { resolveBreadcrumbs, type Crumb } from "../lib/breadcrumbs";
import { useCatalog } from "@/entities/catalog";
import { copy } from "@/shared/copy";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/shared/ui/breadcrumb";
import { Skeleton } from "@/shared/ui/skeleton";

function CatalogCrumbLabel({ catalogId }: { catalogId: string }) {
  const { data: catalog, isPending } = useCatalog(catalogId);

  if (isPending) {
    return <Skeleton className="h-4 w-16" />;
  }
  // A failed load keeps the crumb usable: the id is still a valid way back.
  return <>{catalog?.display_name ?? catalogId}</>;
}

function CrumbLabel({ crumb }: { crumb: Crumb }) {
  return crumb.kind === "catalog" ? (
    <CatalogCrumbLabel catalogId={crumb.catalogId} />
  ) : (
    <>{crumb.label}</>
  );
}

export function AppBreadcrumb() {
  const crumbs = resolveBreadcrumbs(usePathname());

  if (crumbs.length === 0) {
    return null;
  }

  return (
    <Breadcrumb aria-label={copy.shell.breadcrumb}>
      <BreadcrumbList>
        {crumbs.map((crumb, index) => (
          <Fragment
            key={
              crumb.kind === "static" ? (crumb.href ?? crumb.label) : crumb.href
            }
          >
            {index > 0 ? <BreadcrumbSeparator /> : null}
            <BreadcrumbItem>
              {index === crumbs.length - 1 ? (
                <BreadcrumbPage>
                  <CrumbLabel crumb={crumb} />
                </BreadcrumbPage>
              ) : crumb.href ? (
                <BreadcrumbLink asChild>
                  <Link href={crumb.href}>
                    <CrumbLabel crumb={crumb} />
                  </Link>
                </BreadcrumbLink>
              ) : (
                <span>
                  <CrumbLabel crumb={crumb} />
                </span>
              )}
            </BreadcrumbItem>
          </Fragment>
        ))}
      </BreadcrumbList>
    </Breadcrumb>
  );
}
