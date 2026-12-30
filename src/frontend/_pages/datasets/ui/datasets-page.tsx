import { Suspense } from "react";

import { UploadDatasetDialog } from "@/features/upload-dataset";
import { listCatalogsForPage } from "@/modules/catalog/public";
import { listUploadBatchesForPage } from "@/modules/uploads/public";
import { copy } from "@/shared/copy";

import { uploadBatchQueryFromSearchParams } from "../lib/upload-batch-search-params";
import { DatasetsPageContent } from "./datasets-page-content";
import { DatasetsPageLoading } from "./datasets-page-loading";

type DatasetsPageProps = {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
};

export function DatasetsPage({ searchParams }: DatasetsPageProps) {
  return (
    <div className="flex w-full flex-col gap-4 px-6 py-6">
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-foreground text-lg font-semibold tracking-tight">
          {copy.datasets.title}
        </h1>
        <UploadDatasetDialog />
      </div>
      <Suspense fallback={<DatasetsPageLoading />}>
        <DatasetsTable searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function DatasetsTable({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const params = await searchParams;
  const [data, catalogs] = await Promise.all([
    listUploadBatchesForPage(uploadBatchQueryFromSearchParams(params)),
    listCatalogsForPage(),
  ]);
  return (
    <DatasetsPageContent
      catalogs={catalogs.map((catalog) => ({
        id: catalog.id,
        display_name: catalog.display_name,
      }))}
      data={data}
      params={params}
    />
  );
}
