import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ViewVersionDeleteDialog } from "./view-version-delete-dialog";
import { copy } from "@/shared/copy";
import { makeCatalogView } from "../../../../../tests/msw/rules-fixtures";
import { server } from "../../../../../tests/msw/server";

const deleteCopy = copy.catalogs.views.deleteVersion;
const VERSIONS_URL = "/api/catalogs/:catalogId/views/:viewId/versions";
const base = makeCatalogView();
const latest = { ...base.latest_version, id: "VWV-2", version_number: 2 };
const older = { ...latest, id: "VWV-1", version_number: 1 };
const view = { ...base, latest_version: latest };

function stubVersions(items: (typeof latest)[]) {
  server.use(http.get(VERSIONS_URL, () => HttpResponse.json({ items })));
}

function renderDialog() {
  const onClose = vi.fn();
  const onViewRemoved = vi.fn();
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  render(
    <QueryClientProvider client={client}>
      <ViewVersionDeleteDialog
        catalogId="CAT-TEST-1"
        onClose={onClose}
        onViewRemoved={onViewRemoved}
        view={view}
      />
    </QueryClientProvider>,
  );
  return { client, onClose, onViewRemoved };
}

function confirmButton() {
  return screen.getByRole("button", { name: copy.common.delete });
}

afterEach(() => {
  cleanup();
});

describe("ViewVersionDeleteDialog", () => {
  it("deletes only the chosen version", async () => {
    stubVersions([latest, older]);
    const deleted: unknown[] = [];
    server.use(
      http.delete(`${VERSIONS_URL}/:versionId`, ({ params }) => {
        deleted.push(params.versionId);
        return HttpResponse.json({ ok: true });
      }),
    );
    const user = userEvent.setup();
    const { client, onClose, onViewRemoved } = renderDialog();

    const picker = await screen.findByLabelText(
      copy.catalogs.views.form.version,
    );
    expect(picker).toHaveValue("VWV-2");
    expect(
      screen.getByText(deleteCopy.description.replace("{name}", view.name)),
    ).toBeVisible();

    await user.selectOptions(picker, "VWV-1");
    await user.click(confirmButton());

    await waitFor(() => {
      expect(onClose).toHaveBeenCalledOnce();
    });
    expect(onViewRemoved).not.toHaveBeenCalled();
    expect(deleted).toEqual(["VWV-1"]);
    expect(picker).toHaveValue("VWV-1");
    const cached = client
      .getQueryCache()
      .findAll()
      .map((query) => query.state.data);
    expect(cached).toContainEqual({ items: [latest] });
  });

  it("warns that deleting the only version removes the query", async () => {
    stubVersions([latest]);
    server.use(
      http.delete(`${VERSIONS_URL}/:versionId`, () =>
        HttpResponse.json({ ok: true }),
      ),
    );
    const user = userEvent.setup();
    const { onViewRemoved } = renderDialog();

    expect(
      await screen.findByText(
        deleteCopy.lastDescription.replace("{name}", view.name),
      ),
    ).toBeVisible();
    await user.click(confirmButton());
    await waitFor(() => {
      expect(onViewRemoved).toHaveBeenCalledOnce();
    });
  });

  it("offers only the versions that still exist", async () => {
    stubVersions([older]);
    renderDialog();

    expect(
      await screen.findByLabelText(copy.catalogs.views.form.version),
    ).toHaveValue("VWV-1");
  });

  it("requires a new choice when the chosen version is gone after a failed delete", async () => {
    stubVersions([latest, older]);
    server.use(
      http.delete(`${VERSIONS_URL}/:versionId`, () => {
        stubVersions([older]);
        return HttpResponse.json({ detail: "Forbidden" }, { status: 403 });
      }),
    );
    const user = userEvent.setup();
    const { onClose } = renderDialog();

    await screen.findByLabelText(copy.catalogs.views.form.version);
    await user.click(confirmButton());

    expect(
      await screen.findByText(copy.standard.editor.errors.forbidden),
    ).toBeVisible();
    expect(onClose).not.toHaveBeenCalled();
    const picker = screen.getByLabelText(copy.catalogs.views.form.version);
    expect(picker).toHaveValue("");
    expect(confirmButton()).toBeDisabled();

    await user.selectOptions(picker, "VWV-1");
    expect(confirmButton()).toBeEnabled();
  });

  it("shows the trace id of an unexpected delete failure", async () => {
    stubVersions([latest, older]);
    server.use(
      http.delete(`${VERSIONS_URL}/:versionId`, () =>
        HttpResponse.json(
          { detail: "Failed", trace_id: "trace-remove" },
          { status: 500 },
        ),
      ),
    );
    const user = userEvent.setup();
    renderDialog();

    await screen.findByLabelText(copy.catalogs.views.form.version);
    await user.click(confirmButton());
    expect(await screen.findByRole("alert")).toHaveTextContent("trace-remove");
  });

  it("blocks deleting when the versions cannot be loaded and allows a retry", async () => {
    server.use(
      http.get(VERSIONS_URL, () =>
        HttpResponse.json(
          { detail: "Failed", trace_id: "trace-del" },
          { status: 500 },
        ),
      ),
    );
    const user = userEvent.setup();
    renderDialog();

    expect(await screen.findByText(deleteCopy.loadError)).toBeVisible();
    expect(screen.getByText("trace-del")).toBeVisible();
    expect(confirmButton()).toBeDisabled();

    stubVersions([latest]);
    await user.click(screen.getByRole("button", { name: copy.common.retry }));
    expect(
      await screen.findByLabelText(copy.catalogs.views.form.version),
    ).toHaveValue("VWV-2");
    expect(confirmButton()).toBeEnabled();
  });
});
