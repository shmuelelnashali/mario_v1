import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";

import {
  createUser,
  deleteUserGlobalPermission,
  fetchUsers,
  patchUser,
  putUserGlobalPermission,
} from "./users-api";
import { UsersApiError } from "./users-api-error";
import { usersErrorMessage } from "../lib/users-error-message";
import { server } from "../../../../../tests/msw/server";
import { copy } from "@/shared/copy";

const userDto = {
  id: "USR-1",
  email: "a@example.com",
  display_name: "A",
  is_super_admin: false,
  disabled_at: null,
  created_at: "2024-01-01T00:00:00.000Z",
  global_permissions: [],
  memberships: [],
};

describe("users-api", () => {
  it("lists and creates users", async () => {
    server.use(
      http.get("/api/users", ({ request }) => {
        const url = new URL(request.url);
        expect(url.searchParams.get("q")).toBe("ann");
        expect(url.searchParams.get("limit")).toBe("20");
        return HttpResponse.json({ items: [userDto], next_cursor: null });
      }),
      http.post("/api/users", async ({ request }) => {
        const body = await request.json();
        expect(body).toMatchObject({
          email: "new@example.com",
          team_id: "TEM-A",
          particular_actions: ["publish"],
        });
        return HttpResponse.json(userDto, { status: 201 });
      }),
    );

    await expect(fetchUsers({ q: "ann", limit: 20 })).resolves.toEqual({
      items: [userDto],
      next_cursor: null,
    });
    await expect(
      createUser({
        email: "new@example.com",
        password: "password12",
        display_name: "New",
        team_id: "TEM-A",
        particular_actions: ["publish"],
      }),
    ).resolves.toEqual(userDto);
  });

  it("patches users and toggles global permissions", async () => {
    server.use(
      http.patch("/api/users/:userId", async ({ request }) => {
        const body = await request.json();
        expect(body).toEqual({ display_name: "Renamed" });
        return HttpResponse.json({ ...userDto, display_name: "Renamed" });
      }),
      http.put("/api/users/:userId/global-permissions", () =>
        HttpResponse.json({ ok: true }),
      ),
      http.delete("/api/users/:userId/global-permissions/:action", () =>
        HttpResponse.json({ ok: true }),
      ),
    );

    await expect(
      patchUser({ userId: "USR-1", body: { display_name: "Renamed" } }),
    ).resolves.toMatchObject({ display_name: "Renamed" });
    await putUserGlobalPermission({
      userId: "USR-1",
      action: "approve_field_standards",
    });
    await deleteUserGlobalPermission({
      userId: "USR-1",
      action: "approve_field_standards",
    });
  });

  it("throws UsersApiError and maps messages", async () => {
    server.use(
      http.get("/api/users", () => new HttpResponse(null, { status: 500 })),
    );
    await expect(fetchUsers()).rejects.toBeInstanceOf(UsersApiError);
    expect(
      usersErrorMessage(new UsersApiError({ status: 403, message: "no" })),
    ).toBe(copy.adminUsers.errors.forbidden);
    expect(
      usersErrorMessage(new UsersApiError({ status: 404, message: "no" })),
    ).toBe(copy.adminUsers.errors.notFound);
    expect(
      usersErrorMessage(new UsersApiError({ status: 409, message: "no" })),
    ).toBe(copy.adminUsers.errors.conflict);
    expect(
      usersErrorMessage(new UsersApiError({ status: 422, message: "no" })),
    ).toBe(copy.adminUsers.errors.validation);
    expect(usersErrorMessage("nope")).toBe(copy.adminUsers.errors.generic);
  });
});
