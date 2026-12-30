"use client";

import { useEffect } from "react";

/**
 * Keeps two scroll containers at the same scrollTop. Writing the same value
 * back fires no scroll event, so the echo from the follower stops itself.
 */
export function useSyncedVerticalScroll(
  first: HTMLElement | null,
  second: HTMLElement | null,
): void {
  useEffect(() => {
    if (!first || !second) {
      return;
    }

    const follow = (source: HTMLElement, target: HTMLElement) => () => {
      if (target.scrollTop !== source.scrollTop) {
        target.scrollTop = source.scrollTop;
      }
    };
    const onFirstScroll = follow(first, second);
    const onSecondScroll = follow(second, first);

    first.addEventListener("scroll", onFirstScroll, { passive: true });
    second.addEventListener("scroll", onSecondScroll, { passive: true });
    return () => {
      first.removeEventListener("scroll", onFirstScroll);
      second.removeEventListener("scroll", onSecondScroll);
    };
  }, [first, second]);
}
