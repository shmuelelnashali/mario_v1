"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { copy } from "@/shared/copy";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { NativeSelect } from "@/shared/ui/native-select";

import { dateInputValue } from "../lib/upload-batch-search-params";

type CatalogOption = {
  id: string;
  display_name: string;
};

type DatasetsFilterBarProps = {
  catalogs: CatalogOption[];
  params: { [key: string]: string | string[] | undefined };
};

function first(value: string | string[] | undefined): string {
  if (Array.isArray(value)) {
    return value[0] ?? "";
  }
  return value ?? "";
}

export function DatasetsFilterBar({
  catalogs,
  params,
}: DatasetsFilterBarProps) {
  const router = useRouter();
  const [uploader, setUploader] = useState(first(params.uploader));

  function replace(next: Record<string, string | undefined>) {
    const search = new URLSearchParams();
    for (const [key, value] of Object.entries(next)) {
      if (value) {
        search.set(key, value);
      }
    }
    const query = search.toString();
    router.replace(query ? `/datasets?${query}` : "/datasets");
  }

  function current(overrides: Record<string, string | undefined> = {}) {
    return {
      scope: first(params.scope) || "mine",
      catalog_id: first(params.catalog_id) || undefined,
      uploader: first(params.uploader) || undefined,
      from: dateInputValue(first(params.from) || undefined) || undefined,
      to: dateInputValue(first(params.to) || undefined) || undefined,
      page_size: first(params.page_size) || "10",
      ...overrides,
    };
  }

  return (
    <form
      className="flex flex-wrap items-end gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        replace(current({ uploader: uploader.trim() || undefined }));
      }}
    >
      <div className="flex flex-col gap-1">
        <Label htmlFor="files-from">{copy.datasets.filters.from}</Label>
        <Input
          id="files-from"
          type="date"
          value={dateInputValue(first(params.from) || undefined)}
          onChange={(event) => {
            replace(current({ from: event.target.value || undefined }));
          }}
        />
      </div>
      <div className="flex flex-col gap-1">
        <Label htmlFor="files-to">{copy.datasets.filters.to}</Label>
        <Input
          id="files-to"
          type="date"
          value={dateInputValue(first(params.to) || undefined)}
          onChange={(event) => {
            replace(current({ to: event.target.value || undefined }));
          }}
        />
      </div>
      <div className="flex flex-col gap-1">
        <Label htmlFor="files-catalog">{copy.datasets.filters.catalog}</Label>
        <NativeSelect
          id="files-catalog"
          value={first(params.catalog_id)}
          onChange={(event) => {
            replace(current({ catalog_id: event.target.value || undefined }));
          }}
        >
          <option value="">{copy.datasets.filters.catalogAll}</option>
          {catalogs.map((catalog) => (
            <option key={catalog.id} value={catalog.id}>
              {catalog.display_name}
            </option>
          ))}
        </NativeSelect>
      </div>
      <div className="flex flex-col gap-1">
        <Label htmlFor="files-scope">{copy.datasets.filters.scope}</Label>
        <NativeSelect
          id="files-scope"
          value={first(params.scope) === "all" ? "all" : "mine"}
          onChange={(event) => {
            replace(current({ scope: event.target.value }));
          }}
        >
          <option value="mine">{copy.datasets.filters.scopeMine}</option>
          <option value="all">{copy.datasets.filters.scopeAll}</option>
        </NativeSelect>
      </div>
      <div className="flex flex-col gap-1">
        <Label htmlFor="files-uploader">{copy.datasets.filters.uploader}</Label>
        <Input
          id="files-uploader"
          value={uploader}
          onChange={(event) => {
            setUploader(event.target.value);
          }}
          onBlur={() => {
            replace(current({ uploader: uploader.trim() || undefined }));
          }}
        />
      </div>
      <div className="flex flex-col gap-1">
        <Label htmlFor="files-page-size">
          {copy.datasets.filters.pageSize}
        </Label>
        <NativeSelect
          id="files-page-size"
          value={first(params.page_size) || "10"}
          onChange={(event) => {
            replace(current({ page_size: event.target.value }));
          }}
        >
          <option value="5">5</option>
          <option value="10">10</option>
          <option value="20">20</option>
          <option value="50">50</option>
        </NativeSelect>
      </div>
    </form>
  );
}
