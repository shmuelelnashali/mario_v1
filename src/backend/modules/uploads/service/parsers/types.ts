import "server-only";

export type DetectedFormat = "csv" | "json" | "xlsx" | "shp" | "gdb";

export type DiscoveredLayer = {
  key: string;
  display_name: string;
  row_count_estimate: number | null;
};

export type ParsedTable = {
  columns: string[];
  rows: Record<string, string>[];
};

export type InspectResult = {
  format: DetectedFormat;
  layers: DiscoveredLayer[];
  notes: string[];
};
