import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import type { ReactElement } from "react";
import { afterEach, describe, expect, it } from "vitest";

import { FieldLibraryActions } from "./field-library-actions";
import { ProposeFieldButton } from "./propose-field-button";
import type { FieldDefinition } from "@/entities/standard";
import { copy } from "@/shared/copy";
import { server } from "../../../../../tests/msw/server";

const proposedField: FieldDefinition = {
  id: "FLD-TEST-2",
  key: "building_floors",
  label_he: "Building floors",
  description: "Total number of floors",
  notes: "For review",
  status: "proposed",
  rejection_reason: null,
  proposed_by: "USR-TEST-1",
  proposed_for_catalog_id: "CAT-TEST-1",
  decided_by: null,
  decided_at: null,
  is_system: false,
  created_at: "2026-01-01T00:00:01.000Z",
  updated_at: "2026-01-01T00:00:01.000Z",
  row_version: 1,
};

const rejectedField: FieldDefinition = {
  ...proposedField,
  id: "FLD-TEST-3",
  key: "notes",
  label_he: "Notes",
  status: "rejected",
  rejection_reason: "Too vague to be useful",
};

const approvedField: FieldDefinition = {
  ...proposedField,
  id: "FLD-TEST-1",
  key: "road_name",
  label_he: "Road name",
  status: "approved",
  notes: null,
};

afterEach(() => {
  cleanup();
});

function renderWithClient(ui: ReactElement) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>,
  );
}

describe("FieldLibraryActions", () => {
  it("shows approve and reject for a proposed field when the user can approve", async () => {
    renderWithClient(<FieldLibraryActions field={proposedField} />);

    expect(
      await screen.findByRole("button", {
        name: copy.standard.library.approve,
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: copy.standard.library.reject.action }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: copy.common.edit }),
    ).toBeInTheDocument();
  });

  it("blocks reject submit when the reason is only whitespace", async () => {
    const user = userEvent.setup();
    renderWithClient(<FieldLibraryActions field={proposedField} />);

    await user.click(
      await screen.findByRole("button", {
        name: copy.standard.library.reject.action,
      }),
    );
    const dialog = await screen.findByRole("dialog");
    const submit = within(dialog).getByRole("button", {
      name: copy.standard.library.reject.submit,
    });
    expect(submit).toBeDisabled();

    await user.type(
      within(dialog).getByLabelText(copy.standard.library.reject.reason),
      "   ",
    );
    expect(submit).toBeDisabled();
  });

  it("rejects with a reason and If-Match", async () => {
    let ifMatch: string | null = null;
    let body: unknown;
    server.use(
      http.post(
        "/api/field-definitions/:fieldId/reject",
        async ({ request }) => {
          ifMatch = request.headers.get("If-Match");
          body = await request.json();
          return HttpResponse.json({
            ...proposedField,
            status: "rejected",
            rejection_reason: "Missing context",
            row_version: 2,
          });
        },
      ),
    );
    const user = userEvent.setup();
    renderWithClient(<FieldLibraryActions field={proposedField} />);

    await user.click(
      await screen.findByRole("button", {
        name: copy.standard.library.reject.action,
      }),
    );
    await user.type(
      screen.getByLabelText(copy.standard.library.reject.reason),
      "Missing context",
    );
    await user.click(
      screen.getByRole("button", {
        name: copy.standard.library.reject.submit,
      }),
    );

    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
    expect(ifMatch).toBe("1");
    expect(body).toEqual({ reason: "Missing context" });
  });

  it("offers resubmit for a rejected field", async () => {
    renderWithClient(<FieldLibraryActions field={rejectedField} />);

    expect(
      await screen.findByRole("button", {
        name: copy.standard.library.resubmit.action,
      }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", {
        name: copy.standard.library.approve,
      }),
    ).not.toBeInTheDocument();
  });

  it("offers retire confirm for an approved field", async () => {
    const user = userEvent.setup();
    let ifMatch: string | null = null;
    server.use(
      http.post("/api/field-definitions/:fieldId/retire", ({ request }) => {
        ifMatch = request.headers.get("If-Match");
        return HttpResponse.json({
          ...approvedField,
          status: "retired",
          row_version: 2,
        });
      }),
    );
    renderWithClient(<FieldLibraryActions field={approvedField} />);

    await user.click(
      await screen.findByRole("button", {
        name: copy.standard.library.retire.action,
      }),
    );
    await user.click(
      screen.getByRole("button", {
        name: copy.standard.library.retire.confirm,
      }),
    );

    await waitFor(() => {
      expect(ifMatch).toBe("1");
    });
  });

  it("hides all actions for system fields", async () => {
    renderWithClient(
      <FieldLibraryActions field={{ ...proposedField, is_system: true }} />,
    );

    await waitFor(() => {
      expect(
        screen.queryByRole("button", {
          name: copy.standard.library.approve,
        }),
      ).not.toBeInTheDocument();
    });
  });

  it("hides approve actions when the user cannot approve", async () => {
    server.use(
      http.get("/api/auth/me", () =>
        HttpResponse.json({
          id: "USR-EDITOR",
          email: "editor@example.com",
          display_name: "Editor",
          is_super_admin: false,
          global_permissions: [],
          memberships: [
            {
              team_id: "TEAM-1",
              title: "Editor",
              permissions: ["edit_catalog_schema"],
            },
          ],
        }),
      ),
    );
    renderWithClient(<FieldLibraryActions field={proposedField} />);

    expect(
      await screen.findByRole("button", { name: copy.common.edit }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", {
        name: copy.standard.library.approve,
      }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", {
        name: copy.standard.library.reject.action,
      }),
    ).not.toBeInTheDocument();
  });

  it("edits proposed meta with If-Match", async () => {
    let ifMatch: string | null = null;
    let body: unknown;
    server.use(
      http.patch("/api/field-definitions/:fieldId", async ({ request }) => {
        ifMatch = request.headers.get("If-Match");
        body = await request.json();
        return HttpResponse.json({
          ...proposedField,
          label_he: "Updated floors",
          row_version: 2,
        });
      }),
    );
    const user = userEvent.setup();
    renderWithClient(<FieldLibraryActions field={proposedField} />);

    await user.click(
      await screen.findByRole("button", { name: copy.common.edit }),
    );
    const labelInput = await screen.findByLabelText(
      copy.standard.library.labelHe,
    );
    await user.clear(labelInput);
    await user.type(labelInput, "Updated floors");
    await user.click(
      screen.getByRole("button", {
        name: copy.standard.library.edit.submit,
      }),
    );

    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
    expect(ifMatch).toBe("1");
    expect(body).toMatchObject({
      key: "building_floors",
      label_he: "Updated floors",
    });
  });

  it("syncs If-Match when the parent field row_version refreshes", async () => {
    let lastIfMatch: string | null = null;
    server.use(
      http.patch("/api/field-definitions/:fieldId", ({ request }) => {
        lastIfMatch = request.headers.get("If-Match");
        return HttpResponse.json({
          ...proposedField,
          row_version: 3,
        });
      }),
    );
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const user = userEvent.setup();
    const { rerender } = render(
      <QueryClientProvider client={queryClient}>
        <FieldLibraryActions field={proposedField} />
      </QueryClientProvider>,
    );

    await user.click(
      await screen.findByRole("button", { name: copy.common.edit }),
    );

    rerender(
      <QueryClientProvider client={queryClient}>
        <FieldLibraryActions field={{ ...proposedField, row_version: 2 }} />
      </QueryClientProvider>,
    );

    await user.click(
      screen.getByRole("button", {
        name: copy.standard.library.edit.submit,
      }),
    );

    await waitFor(() => {
      expect(lastIfMatch).toBe("2");
    });
  });

  it("keeps edit available for a proposal from an archived catalog", async () => {
    server.use(
      http.get("/api/auth/me", () =>
        HttpResponse.json({
          id: "USR-EDITOR",
          email: "editor@example.com",
          display_name: "Editor",
          is_super_admin: false,
          global_permissions: [],
          memberships: [
            {
              team_id: "TEAM-ARCH",
              title: "Editor",
              permissions: ["edit_catalog_schema"],
            },
          ],
        }),
      ),
      http.get("/api/catalogs", ({ request }) => {
        const shouldIncludeArchived =
          new URL(request.url).searchParams.get("include_archived") === "true";
        return HttpResponse.json({
          items: shouldIncludeArchived
            ? [
                {
                  id: "CAT-ARCH",
                  key: "archived_catalog",
                  alias: "Archived catalog EN",
                  display_name: "Archived catalog",
                  description: null,
                  is_active: false,
                  teams: [{ id: "TEAM-ARCH", name: "Team" }],
                  table_count: 0,
                  created_at: "2026-01-01T00:00:00.000Z",
                  updated_at: "2026-01-01T00:00:00.000Z",
                  row_version: 1,
                },
              ]
            : [],
        });
      }),
    );
    renderWithClient(
      <FieldLibraryActions
        field={{ ...proposedField, proposed_for_catalog_id: "CAT-ARCH" }}
      />,
    );

    expect(
      await screen.findByRole("button", { name: copy.common.edit }),
    ).toBeInTheDocument();
  });

  it("keeps the dialog open when resubmit fails after the patch succeeded, then retries with the new version", async () => {
    const patchVersions: string[] = [];
    let resubmitCalls = 0;
    server.use(
      http.patch("/api/field-definitions/:fieldId", ({ request }) => {
        patchVersions.push(request.headers.get("If-Match") ?? "");
        return HttpResponse.json({ ...rejectedField, row_version: 2 });
      }),
      http.post("/api/field-definitions/:fieldId/resubmit", () => {
        resubmitCalls += 1;
        return resubmitCalls === 1
          ? HttpResponse.json({ status: 500 }, { status: 500 })
          : HttpResponse.json({
              ...rejectedField,
              status: "proposed",
              rejection_reason: null,
              row_version: 3,
            });
      }),
    );
    const user = userEvent.setup();
    renderWithClient(<FieldLibraryActions field={rejectedField} />);

    await user.click(
      await screen.findByRole("button", {
        name: copy.standard.library.resubmit.action,
      }),
    );
    const submit = await screen.findByRole("button", {
      name: copy.standard.library.resubmit.submit,
    });
    await user.click(submit);

    expect(
      await screen.findByText(copy.standard.library.errors.generic),
    ).toBeInTheDocument();
    expect(screen.getByRole("dialog")).toBeInTheDocument();

    await user.click(
      screen.getByRole("button", {
        name: copy.standard.library.resubmit.submit,
      }),
    );
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
    expect(resubmitCalls).toBe(2);
    expect(patchVersions[0]).toBe("1");
  });

  it("patches then resubmits a rejected field with If-Match", async () => {
    const ifMatches: string[] = [];
    server.use(
      http.patch("/api/field-definitions/:fieldId", ({ request }) => {
        ifMatches.push(request.headers.get("If-Match") ?? "");
        return HttpResponse.json({
          ...rejectedField,
          label_he: "Notes fixed",
          row_version: 2,
        });
      }),
      http.post("/api/field-definitions/:fieldId/resubmit", ({ request }) => {
        ifMatches.push(request.headers.get("If-Match") ?? "");
        return HttpResponse.json({
          ...rejectedField,
          label_he: "Notes fixed",
          status: "proposed",
          rejection_reason: null,
          row_version: 3,
        });
      }),
    );
    const user = userEvent.setup();
    renderWithClient(<FieldLibraryActions field={rejectedField} />);

    await user.click(
      await screen.findByRole("button", {
        name: copy.standard.library.resubmit.action,
      }),
    );
    const labelInput = await screen.findByLabelText(
      copy.standard.library.labelHe,
    );
    await user.clear(labelInput);
    await user.type(labelInput, "Notes fixed");
    await user.click(
      screen.getByRole("button", {
        name: copy.standard.library.resubmit.submit,
      }),
    );

    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
    expect(ifMatches).toEqual(["1", "2"]);
  });
});

describe("ProposeFieldButton", () => {
  it("opens a meta-only form without type or length fields", async () => {
    const user = userEvent.setup();
    renderWithClient(<ProposeFieldButton />);

    await user.click(
      await screen.findByRole("button", {
        name: copy.standard.library.propose.action,
      }),
    );
    const dialog = await screen.findByRole("dialog");
    expect(
      within(dialog).getByLabelText(copy.standard.library.key),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByLabelText(copy.standard.library.labelHe),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByLabelText(copy.standard.library.propose.catalog),
    ).toBeInTheDocument();
    expect(within(dialog).queryByLabelText(/טיפוס|אורך|data_type/i)).toBeNull();
    expect(
      within(dialog).queryByText(copy.standard.editor.form.dataType),
    ).toBeNull();
  });
});
