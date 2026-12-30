"use client";

import { useRef, useState } from "react";

import { createArea, createMapView, EmptyAreaError } from "@/entities/dataset";
import type {
  AreaGeometry,
  DatasetGridColumns,
  RowPermissions,
  ViewFilter,
} from "@/entities/dataset";
import { RunProgressBar, RunTrackerProvider } from "@/entities/run";
import { useSelectionTiles } from "@/features/select-dataset-rows";
import { copy } from "@/shared/copy";
import { FeatureMap } from "@/widgets/feature-map";
import type { MapCoordinate, MapFocus, MapPick } from "@/widgets/feature-map";
import { SyncedGrids } from "@/widgets/synced-grids";
import type { SyncedGridsHandle } from "@/widgets/synced-grids";

type DatasetWorkspaceViewProps = {
  datasetId: string;
  martinUrl: string;
  basemapUrl: string | null;
  tableName: string;
  extent: [number, number, number, number] | null;
  columns: DatasetGridColumns;
  permissions: RowPermissions;
  /** Open on the rows that wait for approval: what a team lead comes for. */
  startsSentOnly: boolean;
};

/**
 * The map and the grids share one picked feature, both ways by double-click:
 * on the map it selects the feature's row (opening the page that holds it),
 * on a row it highlights the feature and flies the map to it. A feature the
 * grids' filter hides stays put in the table and gets a details card on the
 * map instead.
 */
export function DatasetWorkspaceView({
  datasetId,
  martinUrl,
  basemapUrl,
  tableName,
  extent,
  columns,
  permissions,
  startsSentOnly,
}: DatasetWorkspaceViewProps) {
  const gridsRef = useRef<SyncedGridsHandle | null>(null);
  // A newer pick (on either side) makes an older map pick's answer moot.
  const pickSeqRef = useRef(0);
  const [focus, setFocus] = useState<MapFocus | null>(null);
  const [cardAt, setCardAt] = useState<MapCoordinate | null>(null);
  // The area drawn on the map, part of the filter on screen: the map draws
  // it, the grids filter by it.
  const [areaId, setAreaId] = useState<string | null>(null);
  const [areaError, setAreaError] = useState<string | null>(null);
  // A newer drawing (or a clear) makes an older one's save moot.
  const areaSeqRef = useRef(0);
  // The filter on screen, compiled for the map's tiles (null: no filter).
  const [mapViewId, setMapViewId] = useState<string | null>(null);
  // A newer filter makes an older one's compile moot; the same filter twice
  // (both grids report a mirrored change) is compiled once.
  const mapViewSeqRef = useRef(0);
  const mapViewKeyRef = useRef(
    JSON.stringify({ filterModel: {}, areaId: null }),
  );
  // The rows ticked in the grids, painted on the map: fetched again after every
  // selection write, which the grids make.
  const selectionTiles = useSelectionTiles(datasetId);

  const handleViewFilterChange = async (view: ViewFilter) => {
    const key = JSON.stringify(view);
    if (key === mapViewKeyRef.current) {
      return;
    }
    mapViewKeyRef.current = key;
    const seq = ++mapViewSeqRef.current;
    try {
      const id = await createMapView(datasetId, view);
      if (seq === mapViewSeqRef.current) {
        setMapViewId(id);
      }
    } catch {
      // The map keeps the previous shading; the grids, which own the filter,
      // are unaffected. Forget the key so the next change retries.
      if (seq === mapViewSeqRef.current) {
        mapViewKeyRef.current = "";
      }
    }
  };

  const applyArea = (id: string | null) => {
    setAreaId(id);
    gridsRef.current?.setArea(id);
  };

  const handleAreaDrawn = async (geometry: AreaGeometry): Promise<boolean> => {
    const seq = ++areaSeqRef.current;
    setAreaError(null);
    try {
      const id = await createArea(datasetId, geometry);
      if (seq !== areaSeqRef.current) {
        return false;
      }
      applyArea(id);
      return true;
    } catch (error) {
      if (seq === areaSeqRef.current) {
        // The previous area's outline is already gone from the map; keeping
        // its filter would narrow the grids by a shape nobody can see.
        applyArea(null);
        setAreaError(
          error instanceof EmptyAreaError
            ? copy.map.area.empty
            : copy.map.area.saveFailed,
        );
      }
      return false;
    }
  };

  const handleAreaClear = () => {
    areaSeqRef.current += 1;
    setAreaError(null);
    applyArea(null);
  };

  const handleMapPick = async ({ marioId, coordinate }: MapPick) => {
    const seq = ++pickSeqRef.current;
    setCardAt(null);
    if (!marioId) {
      setFocus(null);
      gridsRef.current?.clearFocus();
      return;
    }
    setFocus({ marioId, fly: false });
    try {
      const isShown = (await gridsRef.current?.reveal(marioId)) ?? true;
      if (!isShown && seq === pickSeqRef.current) {
        setCardAt(coordinate);
      }
    } catch {
      // Locating failed: the feature stays highlighted, and claiming the
      // filter hides it would be a guess.
    }
  };

  const handleRowPick = (marioId: string) => {
    pickSeqRef.current += 1;
    setCardAt(null);
    setFocus({ marioId, fly: true });
  };

  return (
    // A long action (a fill, a selection edit) shows its progress at the top
    // of the page, over the map, without blocking it.
    <RunTrackerProvider>
      <div className="relative flex min-h-0 flex-1 flex-col gap-2 p-2">
        <RunProgressBar />
        <div className="flex min-h-0 basis-1/2 flex-col">
          <FeatureMap
            datasetId={datasetId}
            martinUrl={martinUrl}
            basemapUrl={basemapUrl}
            tableName={tableName}
            extent={extent}
            focus={focus}
            cardAt={cardAt}
            onPick={(pick) => void handleMapPick(pick)}
            onCardClose={() => setCardAt(null)}
            areaId={areaId}
            areaError={areaError}
            onAreaDrawn={handleAreaDrawn}
            onAreaClear={handleAreaClear}
            viewId={mapViewId}
            selection={selectionTiles}
          />
        </div>
        <div className="min-h-0 basis-1/2">
          <SyncedGrids
            datasetId={datasetId}
            columns={columns}
            permissions={permissions}
            startsSentOnly={startsSentOnly}
            handleRef={gridsRef}
            onRowPick={handleRowPick}
            onAreaClear={handleAreaClear}
            onViewFilterChange={(view) => void handleViewFilterChange(view)}
          />
        </div>
      </div>
    </RunTrackerProvider>
  );
}
