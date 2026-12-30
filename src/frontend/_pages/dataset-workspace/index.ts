// Client-safe entry (error.tsx / loading.tsx). The page reads server-side
// data, so it is exported from index.server.ts — keeping it out of here keeps
// server modules out of the browser bundle.
export { MapPageError } from "./ui/map-page-error";
export { FeatureMapSkeleton as MapPageLoading } from "@/widgets/feature-map";
