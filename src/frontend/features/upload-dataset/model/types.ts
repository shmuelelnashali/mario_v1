import type {
  FileServiceMetadataResponse,
  FileServiceSourcesResponse,
} from "@/shared/api/generated";

export type FileServiceQueryField =
  FileServiceSourcesResponse["sources"][number]["query_fields"][number];

/** A configured file service; its URL and credentials stay on the server. */
export type ApiUploadSource = FileServiceSourcesResponse["sources"][number];

export type UploadDialogMode = "choose" | "manual" | "apiSources" | "apiForm";

/** Files of one item, as the metadata call reports them. */
export type FileServiceItem = FileServiceMetadataResponse["layers"][number];

export type FileServiceFile = FileServiceItem["files"][number];

export type FileServiceLayer = FileServiceFile["layers"][number];

export type FileServiceLayerChoice = {
  fileId: string;
  layerName: string;
  groupId: number;
  /** Feature count of the whole file, as the metadata reported it. */
  fileFeaturesCount: number;
  /** Shown in the progress list in place of a local file name. */
  label: string;
};

/** Layers uploaded together as one Dataset. */
export type FileServiceUploadUnit = {
  label: string;
  layers: FileServiceLayerChoice[];
};

/** Layers picked from one search; each unit becomes its own Dataset. */
export type FileServiceUploadRequest = {
  sourceId: string;
  catalogId: string;
  queryField: FileServiceQueryField;
  queryValue: string;
  uniteLayers: boolean;
  layers: FileServiceLayerChoice[];
};
