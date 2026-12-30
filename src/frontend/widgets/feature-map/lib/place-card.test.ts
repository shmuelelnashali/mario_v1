import { describe, expect, it } from "vitest";

import { placeCard } from "./place-card";

const MAP = { width: 800, height: 600 };
const CARD = { width: 300, height: 200 };

describe("placeCard", () => {
  it("opens upwards, whole and centred, when the card fits above", () => {
    expect(placeCard({ anchor: [400, 400], map: MAP, card: CARD })).toEqual({
      isBelow: false,
      maxHeight: 200,
      offsetX: 0,
    });
  });

  it("opens downwards from a point near the top of the map", () => {
    const placement = placeCard({ anchor: [400, 50], map: MAP, card: CARD });

    expect(placement.isBelow).toBe(true);
    expect(placement.maxHeight).toBe(200);
  });

  it("caps the card to the larger side when neither holds it", () => {
    const placement = placeCard({
      anchor: [400, 250],
      map: MAP,
      card: { width: 300, height: 500 },
    });

    // Below: 600 - 250 - 14 - 10 = 326; above: 250 - 14 - 10 = 226.
    expect(placement).toMatchObject({ isBelow: true, maxHeight: 326 });
  });

  it("opens downwards on a map too short for the minimum either side", () => {
    const placement = placeCard({
      anchor: [400, 100],
      map: { width: 800, height: 200 },
      card: CARD,
    });

    expect(placement).toMatchObject({ isBelow: true, maxHeight: 140 });
  });

  it("nudges the card inside the map's left and right edges", () => {
    const nearLeft = placeCard({ anchor: [50, 400], map: MAP, card: CARD });
    const nearRight = placeCard({ anchor: [780, 400], map: MAP, card: CARD });

    // Half the card is 150: 10 - (50 - 150) = 110; 790 - (780 + 150) = -140.
    expect(nearLeft.offsetX).toBe(110);
    expect(nearRight.offsetX).toBe(-140);
  });
});
