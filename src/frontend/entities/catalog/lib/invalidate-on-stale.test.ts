import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";

import { CatalogsApiError } from "../api/catalogs-api-error";
import { invalidateCatalogsOnStale } from "./invalidate-on-stale";

describe("invalidateCatalogsOnStale", () => {
  it("invalidates catalog queries on 412", () => {
    const queryClient = new QueryClient();
    const invalidate = vi.spyOn(queryClient, "invalidateQueries");

    const hasInvalidated = invalidateCatalogsOnStale(
      queryClient,
      new CatalogsApiError({ status: 412, message: "stale" }),
    );

    expect(hasInvalidated).toBe(true);
    expect(invalidate).toHaveBeenCalledOnce();
  });

  it("ignores non-412 errors", () => {
    const queryClient = new QueryClient();
    const invalidate = vi.spyOn(queryClient, "invalidateQueries");

    expect(
      invalidateCatalogsOnStale(
        queryClient,
        new CatalogsApiError({ status: 409, message: "conflict" }),
      ),
    ).toBe(false);
    expect(invalidateCatalogsOnStale(queryClient, new Error("boom"))).toBe(
      false,
    );
    expect(invalidate).not.toHaveBeenCalled();
  });
});
