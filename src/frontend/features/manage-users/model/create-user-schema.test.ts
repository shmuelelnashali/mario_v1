import { describe, expect, it } from "vitest";

import {
  createUserFormSchema,
  selectedGlobalActions,
  toCreateUserBody,
} from "./create-user-schema";

describe("createUserFormSchema", () => {
  it("requires team_id for managers", () => {
    const result = createUserFormSchema({ requireTeam: true }).safeParse({
      email: "a@example.com",
      password: "password12",
      display_name: "A",
      title: "",
      is_super_admin: false,
      particular_actions: [],
      global_actions: [],
    });
    expect(result.success).toBe(false);
  });

  it("allows SA create without team", () => {
    const result = createUserFormSchema({ requireTeam: false }).safeParse({
      email: "a@example.com",
      password: "password12",
      display_name: "A",
      title: "",
      is_super_admin: true,
      particular_actions: [],
      global_actions: [],
    });
    expect(result.success).toBe(true);
  });
});

describe("toCreateUserBody", () => {
  it("strips super-admin flag for managers and omits empty title", () => {
    expect(
      toCreateUserBody(
        {
          email: "a@example.com",
          password: "password12",
          display_name: "A",
          team_id: "TEM-A",
          title: "  ",
          is_super_admin: true,
          particular_actions: ["publish"],
          global_actions: ["approve_field_standards"],
        },
        { allowSuperAdmin: false },
      ),
    ).toEqual({
      email: "a@example.com",
      password: "password12",
      display_name: "A",
      is_super_admin: false,
      team_id: "TEM-A",
      particular_actions: ["publish"],
    });
  });

  it("omits particular_actions when no team is selected", () => {
    expect(
      toCreateUserBody(
        {
          email: "a@example.com",
          password: "password12",
          display_name: "A",
          title: "",
          is_super_admin: false,
          particular_actions: ["publish"],
          global_actions: [],
        },
        { allowSuperAdmin: true },
      ).particular_actions,
    ).toBeUndefined();
  });
});

describe("selectedGlobalActions", () => {
  it("filters unknown actions", () => {
    expect(
      selectedGlobalActions({
        email: "a@example.com",
        password: "password12",
        display_name: "A",
        title: "",
        is_super_admin: false,
        particular_actions: [],
        global_actions: ["approve_field_standards", "not-real"],
      }),
    ).toEqual(["approve_field_standards"]);
  });
});
