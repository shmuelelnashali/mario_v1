"use client";

import { useSyncExternalStore } from "react";

function subscribeMounted(onChange: () => void): () => void {
  let isCancelled = false;
  queueMicrotask(() => {
    if (!isCancelled) {
      onChange();
    }
  });
  return () => {
    isCancelled = true;
  };
}

function getMountedSnapshot(): boolean {
  return true;
}

function getMountedServerSnapshot(): boolean {
  return false;
}

/**
 * `false` on the server and while a tree hydrates, `true` afterwards (and from
 * the first render of a tree mounted on the client). Use it for state the
 * server render cannot know, so hydration matches the server HTML.
 */
export function useHasMounted(): boolean {
  return useSyncExternalStore(
    subscribeMounted,
    getMountedSnapshot,
    getMountedServerSnapshot,
  );
}
