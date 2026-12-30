import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { afterEach, describe, expect, it } from "vitest";

import { AdminRulesContent } from "./admin-rules-content";
import { copy } from "@/shared/copy";
import { stubVirtualViewport } from "../../../../../tests/helpers/virtual-viewport";
import { server } from "../../../../../tests/msw/server";

function renderPage() {
  stubVirtualViewport();
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <AdminRulesContent />
    </QueryClientProvider>,
  );
}

afterEach(() => {
  cleanup();
});

describe("AdminRulesContent", () => {
  it("creates a check rule", async () => {
    const user = userEvent.setup();
    renderPage();

    await user.click(
      await screen.findByRole("button", { name: copy.rules.create }),
    );
    await user.selectOptions(
      screen.getByRole("combobox", { name: copy.rules.type }),
      "regex",
    );
    const nameInput = screen.getByRole("textbox", { name: copy.rules.name });
    await user.clear(nameInput);
    await user.type(nameInput, "Must have text");
    await user.click(screen.getByRole("button", { name: copy.rules.save }));

    await waitFor(() => {
      expect(screen.getAllByText("Must have text").length).toBeGreaterThan(0);
    });
  });

  it("lists fill rules on their own tab", async () => {
    const user = userEvent.setup();
    renderPage();

    await user.click(
      await screen.findByRole("tab", { name: copy.rules.tabs.fill }),
    );

    expect(await screen.findByText("Trim")).toBeInTheDocument();
  });

  it("hides edit actions when the user cannot manage rules", async () => {
    server.use(
      http.get("/api/auth/me", () =>
        HttpResponse.json({
          id: "USR-VIEW",
          email: "view@example.com",
          display_name: "Viewer",
          is_super_admin: false,
          global_permissions: [],
          memberships: [],
        }),
      ),
    );
    renderPage();

    expect(
      await screen.findByRole("heading", { name: copy.rules.title }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: copy.rules.create }),
    ).not.toBeInTheDocument();
  });
});
