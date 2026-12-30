"use client";

import dynamic from "next/dynamic";

import { Skeleton } from "@/shared/ui/skeleton";

// AG Grid Enterprise is heavy and browser-only: keep it out of the shared
// bundle and off the server render.
export const SyncedGridsLazy = dynamic(
  () => import("./synced-grids").then((module) => module.SyncedGrids),
  {
    ssr: false,
    loading: () => <Skeleton className="h-full w-full" />,
  },
);
