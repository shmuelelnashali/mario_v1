import { describe, expect, it } from "vitest";

import { featureStyle } from "./style";

const ORANGE = "245, 158, 11";
const RED = "239, 68, 68";

describe("featureStyle", () => {
  it("paints the filter's features orange while a filter is on", () => {
    const style = JSON.stringify(featureStyle({ isFiltering: true }));

    expect(style).toContain('["==",["get","filtered_out"],0]');
    expect(style).toContain(ORANGE);
  });

  it("paints nothing orange without a filter, as every feature then reads not hidden", () => {
    const style = JSON.stringify(featureStyle({ isFiltering: false }));

    expect(style).not.toContain("filtered_out");
    expect(style).not.toContain(ORANGE);
  });

  it("checks selected before the filter, so red wins over orange", () => {
    const fill = JSON.stringify(
      featureStyle({ isFiltering: true })["fill-color"],
    );

    expect(fill.indexOf(RED)).toBeLessThan(fill.indexOf(ORANGE));
  });
});
