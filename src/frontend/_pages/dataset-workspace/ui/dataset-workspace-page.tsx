import { notFound } from "next/navigation";
import { Suspense } from "react";

import {
  getBasemapUrl,
  getDatasetGridColumns,
  getDatasetMapLayer,
  getDatasetRowPermissions,
  getTileServerUrl,
} from "@/modules/datasets/public";
import { Skeleton } from "@/shared/ui/skeleton";

import { DatasetWorkspaceView } from "./dataset-workspace-view";

type DatasetWorkspacePageProps = {
  params: Promise<{ datasetId: string }>;
};

export function DatasetWorkspacePage({ params }: DatasetWorkspacePageProps) {
  return (
    <Suspense fallback={<Skeleton className="min-h-0 flex-1 rounded-none" />}>
      <DatasetWorkspace params={params} />
    </Suspense>
  );
}

/** One Dataset on one screen: its features on the map, its rows in the grids. */
async function DatasetWorkspace({ params }: DatasetWorkspacePageProps) {
  const { datasetId } = await params;
  const [layer, columns] = await Promise.all([
    getDatasetMapLayer(datasetId),
    getDatasetGridColumns(datasetId),
  ]);
  if (!layer || !columns) {
    notFound();
  }
  const { isTeamLead, ...permissions } =
    await getDatasetRowPermissions(datasetId);
  return (
    <DatasetWorkspaceView
      datasetId={datasetId}
      // Request time, not build time: the tile server differs per environment.
      martinUrl={getTileServerUrl()}
      basemapUrl={getBasemapUrl()}
      tableName={layer.tableName}
      extent={layer.extent}
      columns={columns}
      permissions={permissions}
      startsSentOnly={isTeamLead}
    />
  );
}
