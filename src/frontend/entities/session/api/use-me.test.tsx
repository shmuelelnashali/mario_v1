import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

import { meQueryKey } from "./me-keys";
import { useMe } from "./use-me";

function Probe() {
  const { data, isPending } = useMe();
  return <p>{isPending ? "pending" : data?.display_name}</p>;
}

function buildTree(queryClient: QueryClient) {
  return (
    <QueryClientProvider client={queryClient}>
      <Probe />
    </QueryClientProvider>
  );
}

afterEach(() => {
  document.body.innerHTML = "";
});

describe("useMe", () => {
  it("hydrates like the server even when the user is already cached", async () => {
    const container = document.createElement("div");
    container.innerHTML = renderToString(buildTree(new QueryClient()));
    document.body.append(container);
    const cached = new QueryClient();
    cached.setQueryData(meQueryKey, { display_name: "Ada" });
    const onRecoverableError = vi.fn();

    expect(container).toHaveTextContent("pending");
    const root = await act(async () => {
      const hydrated = hydrateRoot(container, buildTree(cached), {
        onRecoverableError,
      });
      await Promise.resolve();
      return hydrated;
    });

    expect(onRecoverableError).not.toHaveBeenCalled();
    expect(container).toHaveTextContent("Ada");
    act(() => root.unmount());
  });
});
