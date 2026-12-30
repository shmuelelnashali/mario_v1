"use client";

import { useRouter } from "next/navigation";

import type { IngestionUploadBatchListResponse } from "@/entities/upload-batch";
import { DeleteUploadBatchButton } from "@/features/delete-upload-batch";
import { OpenUploadBatchButton } from "@/features/open-upload-batch";
import { copy } from "@/shared/copy";
import { Button } from "@/shared/ui/button";
import { DataTable, type DataTableColumn } from "@/shared/ui/data-table";

import { ApprovalProgressCircle } from "./approval-progress-circle";
import { DatasetsFilterBar } from "./datasets-filter-bar";

const createdAtFormat = new Intl.DateTimeFormat("he-IL", {
  dateStyle: "short",
  timeStyle: "short",
});

type BatchRow = IngestionUploadBatchListResponse["items"][number];

const columns: DataTableColumn<BatchRow>[] = [
  {
    id: "name",
    header: copy.datasets.columns.name,
    value: (row) => row.name,
  },
  {
    id: "uploader",
    header: copy.datasets.columns.uploader,
    value: (row) => row.uploader_display_name,
  },
  {
    id: "createdAt",
    header: copy.datasets.columns.createdAt,
    value: (row) => createdAtFormat.format(new Date(row.created_at)),
  },
  {
    id: "catalog",
    header: copy.datasets.columns.catalog,
    value: (row) => row.catalog_name ?? "",
  },
  {
    id: "files",
    header: copy.datasets.columns.files,
    value: (row) =>
      row.file_count === 1
        ? (row.file_names[0] ?? String(row.file_count))
        : String(row.file_count),
  },
  {
    id: "approval",
    header: copy.datasets.columns.approval,
    value: (row) =>
      row.approved_count === null || row.in_progress_count === null
        ? ""
        : `${row.approved_count}/${row.approved_count + row.in_progress_count}`,
    cell: (row) =>
      row.approved_count === null || row.in_progress_count === null ? null : (
        <ApprovalProgressCircle
          approvedCount={row.approved_count}
          inProgressCount={row.in_progress_count}
        />
      ),
    sortable: false,
  },
  {
    id: "actions",
    header: copy.datasets.columns.actions,
    value: () => "",
    sortable: false,
    cell: (row) => (
      <div className="flex items-center justify-end gap-2">
        <OpenUploadBatchButton batch={row} />
        <DeleteUploadBatchButton batchId={row.batch_id} />
      </div>
    ),
  },
];

type DatasetsPageContentProps = {
  data: IngestionUploadBatchListResponse;
  catalogs: Array<{ id: string; display_name: string }>;
  params: { [key: string]: string | string[] | undefined };
};

export function DatasetsPageContent({
  data,
  catalogs,
  params,
}: DatasetsPageContentProps) {
  const router = useRouter();
  const pageCount = Math.max(1, Math.ceil(data.total / data.page_size));

  function goToPage(page: number) {
    const search = new URLSearchParams();
    const entries: Array<[string, string | string[] | undefined]> = [
      ["scope", params.scope],
      ["catalog_id", params.catalog_id],
      ["uploader", params.uploader],
      ["from", params.from],
      ["to", params.to],
      ["page_size", params.page_size],
    ];
    for (const [key, value] of entries) {
      const first = Array.isArray(value) ? value[0] : value;
      if (first) {
        search.set(key, first);
      }
    }
    if (page > 1) {
      search.set("page", String(page));
    }
    const query = search.toString();
    router.replace(query ? `/datasets?${query}` : "/datasets");
  }

  return (
    <div className="flex flex-col gap-4">
      <DatasetsFilterBar catalogs={catalogs} params={params} />
      <DataTable
        columns={columns}
        data={data.items}
        emptyMessage={copy.datasets.empty}
        getRowId={(row) => row.batch_id}
        label={copy.datasets.title}
      />
      <div className="flex items-center justify-end gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={data.page <= 1}
          onClick={() => {
            goToPage(data.page - 1);
          }}
        >
          {copy.datasets.previousPage}
        </Button>
        <span className="text-muted-foreground text-sm">
          {data.page}/{pageCount}
        </span>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={data.page >= pageCount}
          onClick={() => {
            goToPage(data.page + 1);
          }}
        >
          {copy.datasets.nextPage}
        </Button>
      </div>
    </div>
  );
}
