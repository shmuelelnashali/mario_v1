export type UploadBusyPhase = "idle" | "uploading" | "inspecting" | "importing";

export type UploadErrorKind = "upload" | "inspect" | "import" | null;

export type { UploadByteProgress } from "../lib/upload-progress";

export type UploadResumeLayer = {
  key: string;
  display_name: string;
  selected: boolean;
  imported_rows: number | null;
  column_config: Array<{
    source_name: string;
    physical_name: string;
    pg_type: string;
    nullable: boolean;
    sample_values: string[];
  }> | null;
};

export type UploadResumeSnapshot = {
  status: string;
  dataset_id: string | null;
  catalog_id: string | null;
  layers: UploadResumeLayer[];
  run_id: string | null;
};
