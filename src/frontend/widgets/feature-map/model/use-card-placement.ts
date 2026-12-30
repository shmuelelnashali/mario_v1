import type OlMap from "ol/Map";
import type Overlay from "ol/Overlay";
import type { RefObject } from "react";
import { useLayoutEffect } from "react";

import { CARD_GAP_PX, placeCard } from "../lib/place-card";

/** Caps the card's height (FeatureCard reads it); "none" while measuring. */
const CARD_MAX_HEIGHT_VAR = "--feature-card-max-h";

type CardPlacementOptions = {
  mapRef: RefObject<OlMap | null>;
  overlayRef: RefObject<Overlay | null>;
  /** The overlay's element, the card's host. */
  host: HTMLElement;
  /** Where the card is anchored; null hides it. */
  at: readonly [number, number] | null;
};

/**
 * Shows the card at `at` and keeps it inside the map (lib/place-card): when
 * it opens, and when the map itself changes size (a window resize, the
 * splitter). Not on a pan: re-placing it mid-pan would flip the card out
 * from under the pointer; the card rides along with its point.
 *
 * A layout effect: the card's data arrives from a fetch, and a passive
 * effect could let the card paint on its last side first, then jump.
 */
export function useCardPlacement({
  mapRef,
  overlayRef,
  host,
  at,
}: CardPlacementOptions) {
  const [x, y] = at ?? [Number.NaN, Number.NaN];
  const isShown = at !== null;
  useLayoutEffect(() => {
    const overlay = overlayRef.current;
    const map = mapRef.current;
    overlay?.setPosition(isShown ? [x, y] : undefined);
    if (!isShown || !overlay || !map) {
      return;
    }
    const place = () => {
      const size = map.getSize();
      const pixel = map.getPixelFromCoordinate([x, y]) as
        [number, number] | null;
      if (!size || !pixel) {
        return;
      }
      // Measured uncapped, or each placement would measure the last cap.
      host.style.setProperty(CARD_MAX_HEIGHT_VAR, "none");
      const placement = placeCard({
        anchor: pixel,
        map: { width: size[0] ?? 0, height: size[1] ?? 0 },
        card: { width: host.offsetWidth, height: host.offsetHeight },
      });
      host.style.setProperty(CARD_MAX_HEIGHT_VAR, `${placement.maxHeight}px`);
      overlay.setPositioning(
        placement.isBelow ? "top-center" : "bottom-center",
      );
      overlay.setOffset([
        placement.offsetX,
        placement.isBelow ? CARD_GAP_PX : -CARD_GAP_PX,
      ]);
    };
    place();

    // The map's own box: OpenLayers takes the new size on its own resize
    // handling, so place on the next frame, against the size just taken.
    let frame = 0;
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(place);
    });
    const viewport = map.getViewport();
    if (viewport) {
      observer.observe(viewport);
    }
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, [mapRef, overlayRef, host, isShown, x, y]);
}
