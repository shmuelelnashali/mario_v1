"use client";

import { useSyncExternalStore } from "react";

import { useHasMounted } from "./use-has-mounted";

const MOBILE_BREAKPOINT = 768;
const MOBILE_QUERY = `(max-width: ${MOBILE_BREAKPOINT - 1}px)`;

function subscribe(onChange: () => void): () => void {
  const mediaQuery = window.matchMedia(MOBILE_QUERY);
  mediaQuery.addEventListener("change", onChange);
  return () => mediaQuery.removeEventListener("change", onChange);
}

function getSnapshot(): boolean {
  return window.matchMedia(MOBILE_QUERY).matches;
}

function getServerSnapshot(): boolean {
  return false;
}

/**
 * Returns whether the viewport is mobile-sized.
 * Stays `false` through SSR + hydration, then updates after mount so the
 * Sidebar desktop/Sheet trees do not mismatch.
 */
export function useIsMobile(): boolean {
  const hasMounted = useHasMounted();
  const isMobile = useSyncExternalStore(
    subscribe,
    getSnapshot,
    getServerSnapshot,
  );

  return hasMounted && isMobile;
}
