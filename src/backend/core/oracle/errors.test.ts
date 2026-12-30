import { describe, expect, it } from "vitest";

import { OracleError, violatedConstraint } from "./errors";

describe("OracleError", () => {
  it("keeps the first line and tells a lost connection from a refusal", () => {
    const lost = new OracleError(new Error("NJS-500: connection was closed"));
    const refused = new OracleError(
      new Error("ORA-01017: invalid credential\nHelp: https://docs.example"),
    );

    expect(lost).toMatchObject({ code: "NJS-500", isTransient: true });
    expect(refused).toMatchObject({
      code: "ORA-01017",
      isTransient: false,
      message: "ORA-01017: invalid credential",
    });
    expect(new OracleError("odd")).toMatchObject({
      code: null,
      isTransient: false,
    });
  });
});

describe("violatedConstraint", () => {
  it("reads the name with and without the table details", () => {
    expect(
      violatedConstraint("ORA-00001: unique constraint (GIS.R_E) violated"),
    ).toBe("GIS.R_E");
    expect(
      violatedConstraint(
        "ORA-00001: unique constraint (GIS.R_E) violated on table GIS.R columns (ENTITY_ID)",
      ),
    ).toBe("GIS.R_E");
    expect(violatedConstraint("ORA-01400: cannot insert NULL")).toBeNull();
  });
});
