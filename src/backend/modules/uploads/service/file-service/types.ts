import "server-only";

/** Time window sent as `record_collection_time: { match: { lte, gt } }`. */
export type TimeRange = {
  lte?: string;
  gt?: string;
};

/** Search fields: each field maps to the values it must match. */
export type QueryFields = {
  [field: string]: string[] | TimeRange | number | undefined;
  record_collection_time?: TimeRange;
  page?: number;
  size?: number;
};

/** Mario query plus optional paging for feature pages. */
export type FileSourceQuery = QueryFields;

export type FileServiceConnection = {
  baseUrl: string;
  username: string;
  authorization: string;
  timeoutMs?: number;
};

export type FileServiceField = {
  alias: string | null;
  key: string;
};

export type FileServiceSpatialReference = {
  epsg: number | string | null;
  wkt: string | null;
  isGuessed: boolean | null;
  name: string | null;
};

/** One layer of a file, as the file service describes it. */
export type FileServiceLayerInfo = {
  name: string;
  fields: FileServiceField[];
  spatialReference: FileServiceSpatialReference | null;
  geometryType: string | null;
};

/** One file's metadata with its layers. */
export type FileServiceFileInfo = {
  file_id: string;
  item_id: string;
  file_name: string | null;
  file_path: string | null;
  file_md5: string | null;
  extension: string | null;
  record_collection_time: string | null;
  create_date: string | null;
  last_modified_date: string | null;
  file_features_count: number | null;
  layer: FileServiceLayerInfo[];
};

/** Flat feature row; every value is a string and fields may be missing. */
export type FileServiceFeatureRow = Record<string, unknown>;

export type FileServiceFeaturesPage = {
  results: FileServiceFeatureRow[];
  hasMoreResults: boolean;
  nextPage: number | null;
};

export type FileServiceClient = {
  /** File metadata for the query. */
  getFiles: (query: FileSourceQuery) => Promise<FileServiceFileInfo[]>;
  countEntities: (query: FileSourceQuery) => Promise<number>;
  features: (query: FileSourceQuery) => Promise<FileServiceFeaturesPage>;
};
