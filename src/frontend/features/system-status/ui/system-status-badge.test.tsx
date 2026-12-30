import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it } from "vitest";

import { configureApiClient } from "@/shared/api";

import { SystemStatusBadge } from "./system-status-badge";

function Wrapper({ children }: { children: ReactNode }) {
  configureApiClient();
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
}

describe("SystemStatusBadge", () => {
  it("shows health status from the API", async () => {
    render(<SystemStatusBadge />, { wrapper: Wrapper });
    await waitFor(() => {
      expect(screen.getByText("Status: ok")).toBeInTheDocument();
    });
  });
});
