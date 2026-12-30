import { describe, expect, it } from "vitest";
import { z } from "zod";

import { ValidationError } from "../errors";
import { parseJsonBody, parseWithSchema } from "./validate";

const schema = z.object({
  name: z.string().min(1),
});

describe("validate", () => {
  it("parseWithSchema returns data on success", () => {
    expect(parseWithSchema(schema, { name: "Ada" })).toEqual({ name: "Ada" });
  });

  it("parseWithSchema throws ValidationError on failure", () => {
    expect(() => parseWithSchema(schema, { name: "" })).toThrow(
      ValidationError,
    );
  });

  it("parseJsonBody rejects non-json content type", async () => {
    const request = new Request("http://localhost/api", {
      method: "POST",
      headers: { "content-type": "text/plain" },
      body: "x",
    });
    await expect(parseJsonBody(request, schema)).rejects.toBeInstanceOf(
      ValidationError,
    );
  });

  it("parseJsonBody parses a valid JSON body", async () => {
    const request = new Request("http://localhost/api", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "Ada" }),
    });
    await expect(parseJsonBody(request, schema)).resolves.toEqual({
      name: "Ada",
    });
  });
});
