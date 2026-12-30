"use client";

import dynamic from "next/dynamic";

import { FeatureMapSkeleton } from "./feature-map-skeleton";

/** OpenLayers needs the browser (WebGL, DOM): client-only, in its own chunk. */
export const FeatureMap = dynamic(
  () => import("./feature-map-view").then((module) => module.FeatureMapView),
  { ssr: false, loading: () => <FeatureMapSkeleton /> },
);
