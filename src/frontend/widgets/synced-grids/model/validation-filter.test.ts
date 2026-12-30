import { describe, expect, it } from "vitest";

import { statusFilterModel, statusFilterOf } from "./validation-filter";

describe("validation quick filter", () => {
  it("round-trips a status through the column filter", () => {
    const model = { "e:validation_status": statusFilterModel("warning") };
    expect(statusFilterOf(model as never, "e:validation_status")).toBe(
      "warning",
    );
  });

  it("reads no status from another kind of filter", () => {
    const model = {
      "e:validation_status": {
        filterType: "text",
        type: "contains",
        filter: "error",
      },
    };
    expect(statusFilterOf(model as never, "e:validation_status")).toBeNull();
    expect(statusFilterOf({}, "e:validation_status")).toBeNull();
  });

  it("clears the filter for all rows", () => {
    expect(statusFilterModel(null)).toBeNull();
  });
});
