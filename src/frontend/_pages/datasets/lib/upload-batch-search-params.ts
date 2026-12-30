const PAGE_SIZES = new Set(["5", "10", "20", "50"]);

export type UploadBatchSearchParams = {
  scope?: string | string[];
  catalog_id?: string | string[];
  uploader?: string | string[];
  from?: string | string[];
  to?: string | string[];
  page?: string | string[];
  page_size?: string | string[];
};

function firstValue(value: string | string[] | undefined): string | undefined {
  if (Array.isArray(value)) {
    return value[0];
  }
  return value;
}

function dateBound(
  value: string | undefined,
  bound: "start" | "end",
): string | undefined {
  if (!value) {
    return undefined;
  }
  if (value.includes("T")) {
    return value;
  }
  return bound === "start"
    ? `${value}T00:00:00.000Z`
    : `${value}T23:59:59.999Z`;
}

/** Query for the upload-batch list, with defaults the API accepts. */
export function uploadBatchQueryFromSearchParams(params: {
  [key: string]: string | string[] | undefined;
}): Record<string, string | undefined> {
  const pageSize = firstValue(params.page_size);
  return {
    scope: firstValue(params.scope) === "all" ? "all" : "mine",
    catalog_id: firstValue(params.catalog_id),
    uploader: firstValue(params.uploader),
    from: dateBound(firstValue(params.from), "start"),
    to: dateBound(firstValue(params.to), "end"),
    page: firstValue(params.page) ?? "1",
    page_size: pageSize && PAGE_SIZES.has(pageSize) ? pageSize : "10",
  };
}

export function dateInputValue(value: string | undefined): string {
  return value?.slice(0, 10) ?? "";
}
