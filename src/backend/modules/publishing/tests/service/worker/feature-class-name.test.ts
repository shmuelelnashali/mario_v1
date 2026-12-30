import { describe, expect, it } from "vitest";

import { PublishError } from "../../../errors";
import {
  featureClassName,
  kindOfGeometry,
} from "../../../service/worker/feature-class-name";

describe("featureClassName", () => {
  it("is the table's key and the kind, upper case", () => {
    expect(featureClassName("main_roads", "LINE")).toBe("MAIN_ROADS_LINE");
  });

  it("refuses a name Oracle does not take", () => {
    const longest = "a".repeat(24);

    expect(featureClassName(longest, "POINT")).toHaveLength(30);
    expect(() => featureClassName(longest, "POLYGON")).toThrow(PublishError);
    expect(() => featureClassName("main-roads", "LINE")).toThrow(PublishError);
  });
});

describe("kindOfGeometry", () => {
  it("has a class for no geometry and none for a collection", () => {
    expect(kindOfGeometry(null)).toBe("EMPTY");
    expect(kindOfGeometry("GEOMETRYCOLLECTION")).toBeNull();
  });
});
