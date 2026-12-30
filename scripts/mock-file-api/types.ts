export type MockGeometryType = "point" | "line" | "polygon";

export type MockField = {
  alias: string;
  key: string;
};

export type MockSpatialReference = {
  epsg: number;
  wkt: string;
  isGuessed: boolean;
  name: string;
};

export type MockLayerEntry = {
  name: string;
  fields: MockField[];
  spatialReference: MockSpatialReference;
  /** As the service reports it: `Point`, `Polyline` or `Polygon`. */
  geometryType: string;
  entity_count: number;
  /** NDJSON file with one feature per line, relative to the data folder. */
  data_file: string;
};

export type MockFileEntry = {
  file_id: string;
  /** The delivery the file belongs to; several files can share one item. */
  item_id: string;
  file_name: string;
  file_path: string;
  file_md5: string;
  extension: string;
  record_collection_time: string;
  create_date: string;
  last_modified_date: string;
  layers: MockLayerEntry[];
};

export type MockCatalog = {
  files: MockFileEntry[];
};

export type MockCredentials = {
  username: string;
  authorization: string;
};

export const MOCK_CATALOG_FILE = "catalog.json";

export const MAX_PAGE_SIZE = 10_000;
