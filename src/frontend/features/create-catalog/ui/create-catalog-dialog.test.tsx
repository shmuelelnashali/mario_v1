import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { afterEach, describe, expect, it, vi } from "vitest";

import { CreateCatalogDialog } from "./create-catalog-dialog";
import { copy } from "@/shared/copy";
import { server } from "../../../../../tests/msw/server";

const navigation = vi.hoisted(() => ({
  push: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: navigation.push }),
}));

afterEach(() => {
  cleanup();
  navigation.push.mockClear();
});

function renderDialog(open = true) {
  const onOpenChange = vi.fn();
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  render(
    <QueryClientProvider client={queryClient}>
      <CreateCatalogDialog onOpenChange={onOpenChange} open={open} />
    </QueryClientProvider>,
  );
  return { onOpenChange };
}

describe("CreateCatalogDialog", () => {
  it("creates a catalog and navigates to it", async () => {
    let received: unknown;
    server.use(
      http.post("/api/catalogs", async ({ request }) => {
        received = await request.json();
        return HttpResponse.json(
          {
            id: "CAT-NEW-1",
            key: "new_catalog",
            alias: "New Catalog EN",
            display_name: "New Catalog",
            description: "Desc",
            is_active: true,
            teams: [],
            table_count: 0,
            created_at: "2026-01-01T00:00:00.000Z",
            updated_at: "2026-01-01T00:00:00.000Z",
            row_version: 1,
          },
          { status: 201 },
        );
      }),
    );
    const user = userEvent.setup();
    const { onOpenChange } = renderDialog();

    await user.type(
      screen.getByLabelText(copy.catalogs.form.key),
      "new_catalog",
    );
    await user.type(
      screen.getByLabelText(copy.catalogs.form.alias),
      "New Catalog EN",
    );
    await user.type(
      screen.getByLabelText(copy.catalogs.form.displayName),
      "New Catalog",
    );
    await user.type(
      screen.getByLabelText(copy.catalogs.form.description),
      "Desc",
    );
    await user.click(
      screen.getByRole("button", { name: copy.catalogs.create.submit }),
    );

    await waitFor(() => {
      expect(onOpenChange).toHaveBeenCalledWith(false);
    });
    expect(received).toEqual({
      key: "new_catalog",
      alias: "New Catalog EN",
      display_name: "New Catalog",
      description: "Desc",
    });
    expect(navigation.push).toHaveBeenCalledWith("/catalogs/CAT-NEW-1");
  });

  it("keeps the dialog open on 409 conflict", async () => {
    server.use(
      http.post("/api/catalogs", () =>
        HttpResponse.json(
          {
            type: "conflict",
            title: "Conflict",
            status: 409,
            detail: "taken",
            errors: [{ path: "key", message: "taken" }],
          },
          { status: 409 },
        ),
      ),
    );
    const user = userEvent.setup();
    renderDialog();

    await user.type(screen.getByLabelText(copy.catalogs.form.key), "taken");
    await user.type(
      screen.getByLabelText(copy.catalogs.form.alias),
      "Taken EN",
    );
    await user.type(
      screen.getByLabelText(copy.catalogs.form.displayName),
      "Taken",
    );
    await user.click(
      screen.getByRole("button", { name: copy.catalogs.create.submit }),
    );

    expect(
      await screen.findByText(copy.catalogs.errors.conflict),
    ).toBeInTheDocument();
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(navigation.push).not.toHaveBeenCalled();
  });
});
