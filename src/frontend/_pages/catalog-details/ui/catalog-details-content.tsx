"use client";

import type { ReactNode } from "react";

import { useCatalog, type Catalog } from "@/entities/catalog";
import { ManageCatalogActions } from "@/features/manage-catalog";
import { copy } from "@/shared/copy";
import { Badge } from "@/shared/ui/badge";

const DATE_TIME_FORMAT = new Intl.DateTimeFormat("he-IL", {
  dateStyle: "medium",
  timeStyle: "short",
});

type DetailRowProps = {
  label: string;
  children: ReactNode;
};

function DetailRow({ label, children }: DetailRowProps) {
  return (
    <div className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:gap-4">
      <dt className="text-muted-foreground w-40 shrink-0 text-sm">{label}</dt>
      <dd className="text-foreground text-sm">{children}</dd>
    </div>
  );
}

function formatDateTime(value: string): ReactNode {
  return (
    <time dateTime={value}>{DATE_TIME_FORMAT.format(new Date(value))}</time>
  );
}

type CatalogDetailsContentProps = {
  catalogId: string;
  initialData?: Catalog;
};

export function CatalogDetailsContent({
  catalogId,
  initialData,
}: CatalogDetailsContentProps) {
  const { data: catalog } = useCatalog(catalogId, { initialData });

  if (!catalog) {
    return null;
  }

  return (
    <div className="flex flex-col gap-6">
      {!catalog.is_active ? (
        <p
          className="border-border bg-muted/40 rounded-lg border px-3 py-2 text-sm"
          role="status"
        >
          {copy.catalogs.archivedAlert}
        </p>
      ) : null}
      <ManageCatalogActions catalog={catalog} />
      <dl className="flex flex-col gap-4">
        <DetailRow label={copy.catalogs.details.displayName}>
          {catalog.display_name}
        </DetailRow>
        <DetailRow label={copy.catalogs.details.key}>
          <code dir="ltr" className="select-all">
            {catalog.key}
          </code>
        </DetailRow>
        <DetailRow label={copy.catalogs.details.description}>
          {catalog.description ?? (
            <span className="text-muted-foreground">
              {copy.catalogs.details.noDescription}
            </span>
          )}
        </DetailRow>
        <DetailRow label={copy.catalogs.details.status}>
          {catalog.is_active
            ? copy.catalogs.details.statusActive
            : copy.catalogs.details.statusArchived}
        </DetailRow>
        <DetailRow label={copy.catalogs.details.teams}>
          {catalog.teams.length > 0 ? (
            <span className="flex flex-wrap gap-2">
              {catalog.teams.map((team) => (
                <Badge key={team.id} variant="secondary">
                  {team.name}
                </Badge>
              ))}
            </span>
          ) : (
            <span className="text-muted-foreground">
              {copy.catalogs.details.noTeams}
            </span>
          )}
        </DetailRow>
        <DetailRow label={copy.catalogs.details.tableCount}>
          {catalog.table_count}
        </DetailRow>
        <DetailRow label={copy.catalogs.details.createdAt}>
          {formatDateTime(catalog.created_at)}
        </DetailRow>
        <DetailRow label={copy.catalogs.details.updatedAt}>
          {formatDateTime(catalog.updated_at)}
        </DetailRow>
        <DetailRow label={copy.catalogs.details.id}>
          <code dir="ltr" className="select-all">
            {catalog.id}
          </code>
        </DetailRow>
      </dl>
    </div>
  );
}
