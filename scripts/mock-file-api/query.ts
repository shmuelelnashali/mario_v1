import { HttpError } from "./http-error";
import {
  MAX_PAGE_SIZE,
  type MockCatalog,
  type MockFileEntry,
  type MockLayerEntry,
} from "./types";

const FILE_FIELDS = [
  "item_id",
  "file_id",
  "file_name",
  "file_path",
  "file_md5",
  "extension",
] as const;
const LAYER_FIELDS = ["layer_name", "geometry_type"] as const;
const PAGING_FIELDS = new Set(["fetchPaging", "size", "page"]);
const TIME_FIELD = "record_collection_time";

type TimeRange = { lte: number | null; gt: number | null };

/** A parsed request payload: paging plus the filters of each field. */
export type FeatureQuery = {
  fetchPaging: boolean;
  size: number;
  page: number;
  matches: Map<string, Set<string>>;
  time: TimeRange | null;
};

export type FeaturePair = { file: MockFileEntry; layer: MockLayerEntry };

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function matchValues(field: string, value: unknown): Set<string> {
  const match = isRecord(value) ? value.match : undefined;
  if (
    !Array.isArray(match) ||
    match.length === 0 ||
    !match.every((entry) => typeof entry === "string" && entry.length > 0)
  ) {
    throw new HttpError(400, `invalid_${field}`);
  }
  return new Set(match as string[]);
}

function timeBound(value: unknown): number | null {
  if (value === undefined) {
    return null;
  }
  const parsed = typeof value === "string" ? Date.parse(value) : Number.NaN;
  if (Number.isNaN(parsed)) {
    throw new HttpError(400, `invalid_${TIME_FIELD}`);
  }
  return parsed;
}

function timeRange(value: unknown): TimeRange {
  const match = isRecord(value) ? value.match : undefined;
  if (!isRecord(match)) {
    throw new HttpError(400, `invalid_${TIME_FIELD}`);
  }
  const range = { lte: timeBound(match.lte), gt: timeBound(match.gt) };
  if (range.lte === null && range.gt === null) {
    throw new HttpError(400, `invalid_${TIME_FIELD}`);
  }
  return range;
}

type IntegerRange = { fallback: number; min: number; max: number };

function integerInRange(
  body: Record<string, unknown>,
  key: string,
  { fallback, min, max }: IntegerRange,
): number {
  const value = body[key] ?? fallback;
  if (
    typeof value !== "number" ||
    !Number.isInteger(value) ||
    value < min ||
    value > max
  ) {
    throw new HttpError(400, `invalid_${key}`);
  }
  return value;
}

/** Every payload is `fetchPaging`, `size`, `page` and `<field>: { match }`. */
export function parseQuery(body: Record<string, unknown>): FeatureQuery {
  if (typeof body.fetchPaging !== "boolean") {
    throw new HttpError(400, "invalid_fetchPaging");
  }
  const query: FeatureQuery = {
    fetchPaging: body.fetchPaging,
    size: integerInRange(body, "size", {
      fallback: MAX_PAGE_SIZE,
      min: 1,
      max: MAX_PAGE_SIZE,
    }),
    page: integerInRange(body, "page", {
      fallback: 1,
      min: 1,
      max: Number.MAX_SAFE_INTEGER,
    }),
    matches: new Map(),
    time: null,
  };
  const matchFields = new Set<string>([...FILE_FIELDS, ...LAYER_FIELDS]);
  for (const [field, value] of Object.entries(body)) {
    if (PAGING_FIELDS.has(field)) {
      continue;
    }
    if (field === TIME_FIELD) {
      query.time = timeRange(value);
    } else if (matchFields.has(field)) {
      query.matches.set(field, matchValues(field, value));
    } else {
      throw new HttpError(400, `unknown_field_${field}`);
    }
  }
  return query;
}

function allows(
  query: FeatureQuery,
  field: string,
  value: string | undefined,
): boolean {
  const wanted = query.matches.get(field);
  return !wanted || (value !== undefined && wanted.has(value));
}

function fileMatches(file: MockFileEntry, query: FeatureQuery): boolean {
  if (!FILE_FIELDS.every((field) => allows(query, field, file[field]))) {
    return false;
  }
  if (!query.time) {
    return true;
  }
  const collected = Date.parse(file.record_collection_time);
  return (
    (query.time.lte === null || collected <= query.time.lte) &&
    (query.time.gt === null || collected > query.time.gt)
  );
}

function layerMatches(layer: MockLayerEntry, query: FeatureQuery): boolean {
  return (
    allows(query, "layer_name", layer.name) &&
    allows(query, "geometry_type", layer.geometryType)
  );
}

/** Matching layers of matching files, in catalog order. */
export function selectPairs(
  catalog: MockCatalog,
  query: FeatureQuery,
): FeaturePair[] {
  return catalog.files
    .filter((file) => fileMatches(file, query))
    .flatMap((file) =>
      file.layers
        .filter((layer) => layerMatches(layer, query))
        .map((layer) => ({ file, layer })),
    );
}
