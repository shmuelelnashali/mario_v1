"use client";

import "ol/ol.css";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Feature from "ol/Feature";
import OlMap from "ol/Map";
import type MapBrowserEvent from "ol/MapBrowserEvent";
import Overlay from "ol/Overlay";
import View from "ol/View";
import { defaults as defaultControls } from "ol/control/defaults";
import GeoJSON from "ol/format/GeoJSON";
import MVT from "ol/format/MVT";
import type Polygon from "ol/geom/Polygon";
import Draw from "ol/interaction/Draw";
import { defaults as defaultInteractions } from "ol/interaction/defaults";
import VectorLayer from "ol/layer/Vector";
import WebGLVectorTileLayer from "ol/layer/WebGLVectorTile";
import type RenderFeature from "ol/render/Feature";
import VectorSource from "ol/source/Vector";
import VectorTileSource from "ol/source/VectorTile";

import { clickTolerance } from "../lib/click-tolerance";
import { areaStyle, featureStyle, focusStyle } from "../model/style";
import { useCardPlacement } from "../model/use-card-placement";
import { AreaToolbar } from "./area-toolbar";
import { FeatureCard } from "./feature-card";
import { identifyFeature, useDatasetFeature } from "@/entities/dataset";
import type { AreaGeometry } from "@/entities/dataset";
import { copy } from "@/shared/copy";
import {
  createSatelliteLayer,
  createTileGrid4326,
  datasetTileUrl,
  MAP_PROJECTION,
  WORLD_EXTENT,
} from "@/shared/map";
import type { TileSelection } from "@/shared/map";

const MAX_VIEW_ZOOM = 20;
const FIT_PADDING_PX = 24;
// A single building is a tiny extent: flying to it must not zoom in to 20.
const FOCUS_MAX_ZOOM = 18;
const FOCUS_FLY_MS = 600;
// The double-click that closes a polygon also reaches the map as a dblclick;
// one landing this soon after a drawing ended is that click, not a pick.
const DRAW_END_DBLCLICK_MS = 500;

/** [lon, lat] in EPSG:4326. */
export type MapCoordinate = [number, number];

/** The feature to highlight; `fly` moves the map to it as well. */
export type MapFocus = { marioId: string; fly: boolean };

/** A double-click on the map: the feature under it (null for empty ground). */
export type MapPick = { marioId: string | null; coordinate: MapCoordinate };

type FeatureMapViewProps = {
  datasetId: string;
  martinUrl: string;
  /** WMTS address of the satellite background; null draws none. */
  basemapUrl: string | null;
  /** Raw staging table the tiles come from. */
  tableName: string;
  /** [minX, minY, maxX, maxY] in EPSG:4326 to open on; the world when null. */
  extent: [number, number, number, number] | null;
  focus: MapFocus | null;
  /** Where to show the focused feature's details card; hidden when null. */
  cardAt: MapCoordinate | null;
  onPick: (pick: MapPick) => void;
  onCardClose: () => void;
  /** The drawn area in force (by id); null when none. */
  areaId: string | null;
  /** Why the last drawn area was not applied; null when nothing went wrong. */
  areaError: string | null;
  /** A polygon was drawn. Resolves false when it was not applied. */
  onAreaDrawn: (geometry: AreaGeometry) => Promise<boolean>;
  onAreaClear: () => void;
  /**
   * The filter on screen, compiled by the server for the tiles (by id); null
   * when nothing filters. Features it hides come dimmed.
   */
  viewId: string | null;
  /** The viewer's selection, for the tiles (by key); null when nothing is selected. */
  selection: TileSelection | null;
};

/**
 * The features' tile source, for one filter. Feature type spelled out:
 * OpenLayers infers `never` for vector *tile* sources, which the layer
 * rejects.
 */
function createTileSource(url: string): VectorTileSource<RenderFeature> {
  return new VectorTileSource<RenderFeature>({
    format: new MVT(),
    projection: MAP_PROJECTION,
    tileGrid: createTileGrid4326(),
    url,
  });
}

/**
 * The tiles' address, and whether a filter is on: the style paints the
 * filter's features orange only then.
 */
type TilesShown = { url: string; isFiltering: boolean };

type FeatureTileLayer = WebGLVectorTileLayer<
  VectorTileSource<RenderFeature>,
  RenderFeature
>;

/**
 * WebGL, as the POC settled on for this volume on the 4326 grid. Hit
 * detection off: clicks are identified in PostGIS (below), and in the POC it
 * cost p95 frame time 89-299ms against 40ms without it.
 */
function createTileLayer(tiles: TilesShown): FeatureTileLayer {
  return new WebGLVectorTileLayer<
    VectorTileSource<RenderFeature>,
    RenderFeature
  >({
    source: createTileSource(tiles.url),
    style: featureStyle({ isFiltering: tiles.isFiltering }),
    disableHitDetection: true,
  });
}

/**
 * Loads `next` unseen over `shown`, then swaps them once its tiles are in,
 * so the features never blank out while new tiles load. Waits for the new
 * layer's first frame before listening: a `rendercomplete` already on its way
 * from an earlier frame would otherwise swap in a layer with nothing loaded.
 */
function swapWhenLoaded(
  map: OlMap,
  layers: { shown: FeatureTileLayer; next: FeatureTileLayer },
  onSwapped: () => void,
): void {
  const { shown, next } = layers;
  next.setOpacity(0);
  const all = map.getLayers();
  all.insertAt(all.getArray().indexOf(shown) + 1, next);
  next.once("postrender", () => {
    map.once("rendercomplete", () => {
      // Superseded meanwhile: a newer layer took this one's place.
      if (!all.getArray().includes(next)) {
        return;
      }
      next.setOpacity(1);
      map.removeLayer(shown);
      shown.dispose();
      onSwapped();
    });
  });
}

/** The drawn polygon as GeoJSON — EPSG:4326 already, the map's projection. */
function toAreaGeometry(polygon: Polygon): AreaGeometry {
  const ring = polygon.getCoordinates()[0] ?? [];
  return {
    type: "Polygon",
    coordinates: [
      ring.map(([lon = 0, lat = 0]): [number, number] => [lon, lat]),
    ],
  };
}

export function FeatureMapView({
  datasetId,
  martinUrl,
  basemapUrl,
  tableName,
  extent,
  focus,
  cardAt,
  onPick,
  onCardClose,
  areaId,
  areaError,
  onAreaDrawn,
  onAreaClear,
  viewId,
  selection,
}: FeatureMapViewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<OlMap | null>(null);
  // The layer on screen, and the one loading unseen over it, if any.
  const tileLayerRef = useRef<FeatureTileLayer | null>(null);
  const pendingLayerRef = useRef<FeatureTileLayer | null>(null);
  // The filter and the selection on screen, as the tiles' address. Read when
  // the map is built: a rebuild opens on the ones in force.
  const tilesUrl = datasetTileUrl(martinUrl, tableName, { viewId, selection });
  const isFiltering = viewId !== null;
  const tilesRef = useRef<TilesShown>({ url: tilesUrl, isFiltering });
  const cardOverlayRef = useRef<Overlay | null>(null);
  // Created once and kept across map rebuilds. The card's host is a node
  // React never places: OpenLayers moves it into its overlay container, and
  // React only portals the card into it.
  const [focusSource] = useState(() => new VectorSource());
  // The drawn area's outline. Holds at most one feature.
  const [areaSource] = useState(() => new VectorSource());
  const [isDrawing, setIsDrawing] = useState(false);
  const drawEndedAtRef = useRef(0);
  const [cardHost] = useState(() => document.createElement("div"));
  // Each double-click supersedes the one before: an identify answering late
  // must not report a pick the user has already moved past.
  const pickSeqRef = useRef(0);
  // Effect deps are the numbers, not the array: a new array with the same
  // bounds must not rebuild the map.
  const [minX, minY, maxX, maxY] = extent ?? WORLD_EXTENT;

  const { data: focused } = useDatasetFeature(
    datasetId,
    focus?.marioId ?? null,
  );

  // Asked of PostGIS, not hit-tested here: the WebGL tile layer has no
  // forEachFeatureAtCoordinate, so getFeaturesAtPixel silently returns
  // nothing on it (as the POC found), and hit detection is off anyway.
  const handleDoubleClick = useEffectEvent(async (event: MapBrowserEvent) => {
    // While drawing, a double-click closes the polygon; it picks nothing.
    if (
      isDrawing ||
      Date.now() - drawEndedAtRef.current < DRAW_END_DBLCLICK_MS
    ) {
      return;
    }
    const seq = ++pickSeqRef.current;
    const [lon = 0, lat = 0] = event.coordinate;
    const resolution = event.map.getView().getResolution();
    if (resolution === undefined) {
      return;
    }
    try {
      const marioId = await identifyFeature(datasetId, {
        lon,
        lat,
        tolerance: clickTolerance(resolution),
      });
      if (seq === pickSeqRef.current) {
        onPick({ marioId, coordinate: [lon, lat] });
      }
    } catch {
      // A failed identify leaves the selection as it was; there is
      // nothing the user could do about it from here.
    }
  });

  useEffect(() => {
    const container = containerRef.current;
    if (!container) {
      return;
    }

    const layer = createTileLayer(tilesRef.current);

    const background =
      basemapUrl === null ? [] : [createSatelliteLayer(basemapUrl)];
    // One feature fetched by id, so it shows even where the tile's
    // max_features cap left it out.
    const focusLayer = new VectorLayer({
      source: focusSource,
      style: focusStyle,
    });
    const areaLayer = new VectorLayer({ source: areaSource, style: areaStyle });
    const cardOverlay = new Overlay({
      element: cardHost,
      // Its side and offset are set per click (useCardPlacement), so the
      // map's edge never clips it and the map need not pan to show it.
      positioning: "bottom-center",
      // OpenLayers' own classes, plus one that pins the card's origin to the
      // map's left edge (app/globals.css): the page is right-to-left.
      className: "ol-overlay-container ol-selectable mario-card-overlay",
      // Clicks on the card (its close button) must not reach the map.
      stopEvent: true,
    });

    const map = new OlMap({
      target: container,
      // Satellite base first (if any), features over it, the drawn area framing them,
      // the focused feature on top.
      layers: [...background, layer, areaLayer, focusLayer],
      overlays: [cardOverlay],
      // A double-click picks a feature, so it must not also zoom in.
      interactions: defaultInteractions({ doubleClickZoom: false }),
      // OpenLayers' own control titles are English; name the zoom buttons in
      // Hebrew and drop the controls the page does not use.
      controls: defaultControls({
        attribution: false,
        rotate: false,
        zoomOptions: {
          zoomInTipLabel: copy.map.zoomIn,
          zoomOutTipLabel: copy.map.zoomOut,
        },
      }),
      view: new View({
        projection: MAP_PROJECTION,
        extent: [...WORLD_EXTENT],
        maxZoom: MAX_VIEW_ZOOM,
      }),
    });
    map.getView().fit([minX, minY, maxX, maxY], {
      padding: Array(4).fill(FIT_PADDING_PX),
    });
    map.on("dblclick", (event) => {
      void handleDoubleClick(event);
    });
    mapRef.current = map;
    tileLayerRef.current = layer;
    cardOverlayRef.current = cardOverlay;

    return () => {
      map.setTarget(undefined);
      // Frees the WebGL contexts; dev StrictMode mounts twice, and browsers
      // cap live contexts per page. Every layer the map holds, a tile layer
      // still loading after a swap included.
      for (const mapLayer of map.getLayers().getArray()) {
        mapLayer.dispose();
      }
      map.dispose();
      mapRef.current = null;
      tileLayerRef.current = null;
      pendingLayerRef.current = null;
      cardOverlayRef.current = null;
    };
  }, [
    martinUrl,
    basemapUrl,
    tableName,
    minX,
    minY,
    maxX,
    maxY,
    focusSource,
    areaSource,
    cardHost,
  ]);

  // Another filter, other tiles: `filtered_out` is baked into each one. A new
  // source, not setUrl on the old one: after setUrl the WebGL renderer keeps
  // the old URL's tiles as "stale" stand-ins and draws them wherever a new
  // tile is still loading — on every zoom, a flash of the previous shading.
  // Its cache is keyed by source, so a new source never shows the old tiles.
  // The map itself (view, other layers) stays.
  // A selection write is the same: `picked` is baked in, and the selection's
  // revision in the address is what misses Martin's cache.
  // A new layer, not just a new source: a swapped source leaves the layer
  // blank until its tiles arrive, a flash on every selection change. The new
  // layer loads unseen over the old one, which stays until it is ready.
  useEffect(() => {
    if (tilesRef.current.url === tilesUrl) {
      return;
    }
    tilesRef.current = { url: tilesUrl, isFiltering };
    const map = mapRef.current;
    const shown = tileLayerRef.current;
    if (!map || !shown) {
      return;
    }
    // A quicker change wins: the layer still loading for the last one goes.
    const stale = pendingLayerRef.current;
    if (stale) {
      map.removeLayer(stale);
      stale.dispose();
    }
    const next = createTileLayer(tilesRef.current);
    pendingLayerRef.current = next;
    swapWhenLoaded(map, { shown, next }, () => {
      tileLayerRef.current = next;
      pendingLayerRef.current = null;
    });
  }, [tilesUrl, isFiltering]);

  // The polygon is applied by whoever holds the filter; one it did not apply
  // must not stay on the map looking as if it filtered.
  const handleAreaDrawn = useEffectEvent(async (polygon: Polygon) => {
    const isApplied = await onAreaDrawn(toAreaGeometry(polygon));
    if (!isApplied) {
      areaSource.clear();
    }
  });

  // Drawing mode: OpenLayers' Draw adds the closed polygon to the area source.
  // The previous outline is dropped when the new one is FINISHED, not when
  // drawing starts — cancelled halfway, the area in force keeps its outline.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !isDrawing) {
      return;
    }
    const draw = new Draw({ source: areaSource, type: "Polygon" });
    draw.on("drawend", (event) => {
      drawEndedAtRef.current = Date.now();
      areaSource.clear();
      setIsDrawing(false);
      void handleAreaDrawn(event.feature.getGeometry() as Polygon);
    });
    map.addInteraction(draw);
    return () => {
      map.removeInteraction(draw);
    };
  }, [isDrawing, areaSource]);

  // The outline follows the area: dropped by any route — this map's button,
  // the filter bar's chip, a failed save — it leaves the map too. Only on
  // the way from an area to none: a polygon just drawn and still being saved
  // has no id yet, and must not be wiped while it waits for one.
  const shownAreaIdRef = useRef<string | null>(null);
  useEffect(() => {
    if (areaId === null && shownAreaIdRef.current !== null) {
      areaSource.clear();
    }
    shownAreaIdRef.current = areaId;
  }, [areaId, areaSource]);

  // Draw the focused feature; from the table, also fly to it — you cannot see
  // it from there. From a map double-click you are already looking at it, and
  // zooming out from under the cursor would only disorient. `focus` is a dep
  // so picking the same row again flies again.
  useEffect(() => {
    focusSource.clear();
    const geometry = focused?.geometry
      ? new GeoJSON().readGeometry(focused.geometry)
      : null;
    if (!geometry) {
      return;
    }
    focusSource.addFeature(new Feature(geometry));
    if (focus?.fly && focused?.bbox) {
      mapRef.current?.getView().fit(focused.bbox, {
        padding: Array(4).fill(FIT_PADDING_PX),
        maxZoom: FOCUS_MAX_ZOOM,
        duration: FOCUS_FLY_MS,
      });
    }
  }, [focused, focus, focusSource]);

  const cardMarioId = focus?.marioId ?? null;
  const isCardShown =
    cardAt !== null && focused !== undefined && cardMarioId !== null;
  useCardPlacement({
    mapRef,
    overlayRef: cardOverlayRef,
    host: cardHost,
    at: isCardShown ? cardAt : null,
  });

  return (
    <>
      <div className="relative flex min-h-0 flex-1 flex-col">
        <div
          ref={containerRef}
          role="region"
          aria-label={copy.map.label}
          className="min-h-0 flex-1"
        />
        <AreaToolbar
          isDrawing={isDrawing}
          hasArea={areaId !== null}
          error={areaError}
          onDrawToggle={() => {
            setIsDrawing((drawing) => !drawing);
          }}
          onClear={onAreaClear}
        />
      </div>
      {createPortal(
        isCardShown ? (
          <FeatureCard
            marioId={cardMarioId}
            properties={focused.properties}
            onClose={onCardClose}
          />
        ) : null,
        cardHost,
      )}
    </>
  );
}
