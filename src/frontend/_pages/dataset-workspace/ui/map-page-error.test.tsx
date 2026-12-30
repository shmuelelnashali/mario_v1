import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { MapPageError } from "./map-page-error";
import { copy } from "@/shared/copy";

describe("MapPageError", () => {
  // vitest runs with globals: false, so Testing Library does not unmount
  // between tests on its own — without this the second render sees two buttons.
  afterEach(() => {
    cleanup();
  });

  it("announces the failure as an alert", () => {
    render(<MapPageError retry={vi.fn()} />);

    expect(screen.getByRole("alert")).toHaveTextContent(copy.map.loadFailed);
  });

  it("retries when the retry button is clicked", () => {
    const retry = vi.fn();
    render(<MapPageError retry={retry} />);

    fireEvent.click(screen.getByRole("button", { name: copy.map.retry }));

    expect(retry).toHaveBeenCalledOnce();
  });
});
