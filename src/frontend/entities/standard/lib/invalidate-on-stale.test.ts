import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";

import { FieldsApiError } from "../api/fields-api-error";
import { invalidateFieldsOnStale } from "./invalidate-on-stale";

describe("invalidateFieldsOnStale", () => {
  it("invalidates field-definition queries on 412", () => {
    const queryClient = new QueryClient();
    const invalidate = vi.spyOn(queryClient, "invalidateQueries");

    const hasInvalidated = invalidateFieldsOnStale(
      queryClient,
      new FieldsApiError({ status: 412, message: "stale" }),
    );

    expect(hasInvalidated).toBe(true);
    expect(invalidate).toHaveBeenCalledOnce();
  });

  it("ignores non-412 errors", () => {
    const queryClient = new QueryClient();
    const invalidate = vi.spyOn(queryClient, "invalidateQueries");

    expect(
      invalidateFieldsOnStale(
        queryClient,
        new FieldsApiError({ status: 409, message: "conflict" }),
      ),
    ).toBe(false);
    expect(invalidateFieldsOnStale(queryClient, new Error("boom"))).toBe(false);
    expect(invalidate).not.toHaveBeenCalled();
  });
});
