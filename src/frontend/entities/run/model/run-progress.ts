export type RunProgressState = {
  status: string;
  progress: number;
  stage: string | null;
  errorMessage: string | null;
  importedRows: number | null;
  measuredLoaded: number | null;
  measuredTotal: number | null;
  measuredUnit: string | null;
};
