import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";

import {
  createTeam,
  deleteTeam,
  deleteTeamCatalog,
  deleteTeamMember,
  deleteTeamMemberPermission,
  fetchTeamCatalogs,
  fetchTeamMembers,
  fetchTeams,
  putTeamCatalog,
  putTeamMember,
  putTeamMemberPermission,
} from "./teams-api";
import { TeamsApiError } from "./teams-api-error";
import { teamsErrorMessage } from "../lib/teams-error-message";
import { server } from "../../../../../tests/msw/server";
import { copy } from "@/shared/copy";

const teamDto = {
  id: "TEM-A",
  name: "Alpha",
  created_at: "2024-01-01T00:00:00.000Z",
  updated_at: "2024-01-01T00:00:00.000Z",
};

describe("teams-api", () => {
  it("lists teams, members, and catalogs", async () => {
    server.use(
      http.get("/api/teams", () => HttpResponse.json({ items: [teamDto] })),
      http.get("/api/teams/:teamId/members", () =>
        HttpResponse.json({
          items: [
            {
              user_id: "USR-1",
              email: "a@example.com",
              display_name: "A",
              title: null,
              permissions: ["publish"],
            },
          ],
        }),
      ),
      http.get("/api/teams/:teamId/catalogs", () =>
        HttpResponse.json({
          items: [{ catalog_id: "CAT-1", name: "G1" }],
        }),
      ),
    );

    await expect(fetchTeams()).resolves.toEqual({ items: [teamDto] });
    await expect(fetchTeamMembers("TEM-A")).resolves.toEqual({
      items: [
        {
          user_id: "USR-1",
          email: "a@example.com",
          display_name: "A",
          title: null,
          permissions: ["publish"],
        },
      ],
    });
    await expect(fetchTeamCatalogs("TEM-A")).resolves.toEqual({
      items: [{ catalog_id: "CAT-1", name: "G1" }],
    });
  });

  it("creates and deletes a team", async () => {
    server.use(
      http.post("/api/teams", async ({ request }) => {
        const body = await request.json();
        expect(body).toEqual({ name: "Beta" });
        return HttpResponse.json(
          { ...teamDto, id: "TEM-B", name: "Beta" },
          {
            status: 201,
          },
        );
      }),
      http.delete("/api/teams/:teamId", () => HttpResponse.json({ ok: true })),
    );

    await expect(createTeam({ name: "Beta" })).resolves.toMatchObject({
      id: "TEM-B",
      name: "Beta",
    });
    await expect(deleteTeam("TEM-B")).resolves.toBeUndefined();
  });

  it("mutates members, permissions, and catalog links", async () => {
    server.use(
      http.put("/api/teams/:teamId/members/:userId", () =>
        HttpResponse.json({ ok: true }),
      ),
      http.delete("/api/teams/:teamId/members/:userId", () =>
        HttpResponse.json({ ok: true }),
      ),
      http.put("/api/teams/:teamId/members/:userId/permissions", () =>
        HttpResponse.json({ ok: true }),
      ),
      http.delete(
        "/api/teams/:teamId/members/:userId/permissions/:action",
        () => HttpResponse.json({ ok: true }),
      ),
      http.put("/api/teams/:teamId/catalogs/:catalogId", () =>
        HttpResponse.json({ ok: true }),
      ),
      http.delete("/api/teams/:teamId/catalogs/:catalogId", () =>
        HttpResponse.json({ ok: true }),
      ),
    );

    await putTeamMember({
      teamId: "TEM-A",
      userId: "USR-1",
      body: { title: "Lead" },
    });
    await deleteTeamMember({ teamId: "TEM-A", userId: "USR-1" });
    await putTeamMemberPermission({
      teamId: "TEM-A",
      userId: "USR-1",
      action: "publish",
    });
    await deleteTeamMemberPermission({
      teamId: "TEM-A",
      userId: "USR-1",
      action: "publish",
    });
    await putTeamCatalog({ teamId: "TEM-A", catalogId: "CAT-1" });
    await deleteTeamCatalog({ teamId: "TEM-A", catalogId: "CAT-1" });
  });

  it("throws TeamsApiError and maps messages", async () => {
    server.use(
      http.get("/api/teams", () =>
        HttpResponse.json(
          { type: "about:blank", title: "Forbidden", status: 403 },
          { status: 403 },
        ),
      ),
    );
    await expect(fetchTeams()).rejects.toBeInstanceOf(TeamsApiError);
    expect(
      teamsErrorMessage(new TeamsApiError({ status: 403, message: "no" })),
    ).toBe(copy.adminUsers.errors.forbidden);
    expect(
      teamsErrorMessage(new TeamsApiError({ status: 404, message: "no" })),
    ).toBe(copy.adminUsers.errors.notFound);
    expect(
      teamsErrorMessage(new TeamsApiError({ status: 409, message: "no" })),
    ).toBe(copy.adminUsers.errors.conflict);
    expect(
      teamsErrorMessage(new TeamsApiError({ status: 422, message: "no" })),
    ).toBe(copy.adminUsers.errors.validation);
    expect(teamsErrorMessage(new Error("x"))).toBe(
      copy.adminUsers.errors.generic,
    );
  });
});
