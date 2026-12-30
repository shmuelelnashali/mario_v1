/** Between the clicked point and the card. */
export const CARD_GAP_PX = 14;
/** The card never comes closer than this to the map's edge. */
const EDGE_PX = 10;
/**
 * Below this the column list is too short to be of use: a map too short to
 * give the card this much on either side keeps it, and lets the map clip it.
 */
const MIN_CARD_HEIGHT_PX = 140;

type Size = { width: number; height: number };

type PlaceCardInput = {
  /** The clicked point, in map pixels. */
  anchor: readonly [number, number];
  map: Size;
  /** The card at its natural size, uncapped. */
  card: Size;
};

export type CardPlacement = {
  /** Opens downwards from the point; else upwards. */
  isBelow: boolean;
  maxHeight: number;
  /** A sideways nudge that keeps the card inside the map. */
  offsetX: number;
};

/**
 * Up is the preferred side, while the card fits there; else whichever side
 * holds more of it. On a map too short for the minimum on either side it
 * opens down: then the capped card loses the tail of its list, not its head,
 * which says which feature it is about.
 */
function opensBelow(cardHeight: number, above: number, below: number) {
  if (cardHeight > above && (below > above || cardHeight <= below)) {
    return true;
  }
  return above < MIN_CARD_HEIGHT_PX && below < MIN_CARD_HEIGHT_PX;
}

/** OpenLayers offers only left, centre or right: centring is nudged by hand. */
function nudgeX(x: number, cardWidth: number, mapWidth: number): number {
  const half = cardWidth / 2;
  if (x - half < EDGE_PX) {
    return EDGE_PX - (x - half);
  }
  if (x + half > mapWidth - EDGE_PX) {
    return mapWidth - EDGE_PX - (x + half);
  }
  return 0;
}

/**
 * Where the feature card goes so the map does not clip it (the POC's
 * placement): the map's viewport clips overlays, so a card near the top that
 * opens upwards would be cut off, as would one near the bottom opening down.
 * When neither side holds the whole card, its height is capped and its list
 * scrolls.
 */
export function placeCard({
  anchor,
  map,
  card,
}: PlaceCardInput): CardPlacement {
  const [x, y] = anchor;
  const above = y - CARD_GAP_PX - EDGE_PX;
  const below = map.height - y - CARD_GAP_PX - EDGE_PX;
  const isBelow = opensBelow(card.height, above, below);
  const room = Math.max(isBelow ? below : above, MIN_CARD_HEIGHT_PX);
  return {
    isBelow,
    maxHeight: Math.min(card.height, room),
    offsetX: nudgeX(x, card.width, map.width),
  };
}
