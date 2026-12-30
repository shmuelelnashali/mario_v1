"use client";

import type { ReactNode } from "react";

import type { CatalogViewsInitialData } from "../model/catalog-views-initial-data";
import { buildViewDetails } from "../model/view-details";
import { ViewFields } from "./view-fields";
import { ViewLayers } from "./view-layers";
import { ViewSqlDialog } from "./view-sql-dialog";
import { ViewTypeMismatches } from "./view-type-mismatches";
import { useCatalogTables } from "@/entities/catalog";
import {
  useFieldDefinitions,
  useTableFields,
  type CatalogView,
} from "@/entities/standard";
import { problemTraceId } from "@/shared/api";
import { copy } from "@/shared/copy";
import { ErrorState } from "@/shared/ui/error-state";
import { Skeleton } from "@/shared/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/shared/ui/tabs";

const viewsCopy = copy.catalogs.views;
const detailsCopy = viewsCopy.details;

const DATE_TIME_FORMAT = new Intl.DateTimeFormat("he-IL", {
  dateStyle: "medium",
  timeStyle: "short",
});

type ViewDetailsProps = {
  view: CatalogView;
  initialData?: CatalogViewsInitialData;
};

/**
 * Latest version of a VIEW query. Streaming and streaming-history tabs stay
 * out until SDE and the other system are connected. The action that applies
 * the latest version as a VIEW object in SDE belongs to the streaming tab.
 */
export function ViewDetails({ view, initialData }: ViewDetailsProps) {
  const version = view.latest_version;
  return (
    <Tabs
      className="min-w-0 flex-1 gap-4 rounded-lg border p-4"
      defaultValue="details"
    >
      <TabsList>
        <TabsTrigger value="details">{detailsCopy.tab}</TabsTrigger>
      </TabsList>
      <TabsContent className="flex flex-col gap-4" value="details">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex flex-col gap-1">
            <h2 className="text-base font-medium">
              <bdi>{version.alias}</bdi>
            </h2>
            <p className="text-muted-foreground text-sm break-words whitespace-pre-wrap">
              {version.description ?? viewsCopy.noDescription}
            </p>
          </div>
          <ViewSqlDialog sqlText={version.sql_text} />
        </div>
        <dl className="grid gap-3 text-sm sm:grid-cols-3">
          <DetailItem label={viewsCopy.selectedName}>
            <span dir="ltr">{view.name}</span>
          </DetailItem>
          <DetailItem label={viewsCopy.selectedVersion}>
            {version.version_number}
          </DetailItem>
          <DetailItem label={detailsCopy.createdAt}>
            <time dateTime={view.created_at}>
              {DATE_TIME_FORMAT.format(new Date(view.created_at))}
            </time>
          </DetailItem>
        </dl>
        <ViewStructure initialData={initialData} view={view} />
      </TabsContent>
    </Tabs>
  );
}

function DetailItem({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <div>
      <dt className="text-muted-foreground">{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

/**
 * Entity status, standard sync, entity count, and error analysis need a live
 * run against SDE, so they stay out until that connection is opened.
 */
function ViewStructure({ view, initialData }: ViewDetailsProps) {
  const tables = useCatalogTables(view.catalog_id, {
    includeArchived: true,
    initialData: initialData?.tables,
  });
  const tableFields = useTableFields(view.catalog_id, {
    initialData: initialData?.tableFields,
  });
  const definitions = useFieldDefinitions({
    initialData: initialData?.definitions,
  });
  const sources = [tables, tableFields, definitions];

  if (sources.some((source) => source.isPending)) {
    return <Skeleton className="h-48 w-full" />;
  }
  const failure = sources.find((source) => source.data === undefined);
  if (failure) {
    return (
      <ErrorState
        onRetry={() => {
          for (const source of sources) {
            void source.refetch();
          }
        }}
        title={detailsCopy.loadError}
        traceId={problemTraceId(failure.error)}
      />
    );
  }

  const details = buildViewDetails({
    version: view.latest_version,
    tables: tables.data ?? [],
    tableFields: tableFields.data ?? [],
    definitions: definitions.data ?? [],
  });
  return (
    <>
      <ViewTypeMismatches mismatches={details.mismatches} />
      <ViewLayers layers={details.layers} />
      <ViewFields excluded={details.excluded} included={details.included} />
    </>
  );
}
