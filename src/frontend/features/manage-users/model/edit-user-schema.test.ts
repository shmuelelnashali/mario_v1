import { describe, expect, it } from "vitest";

import { editUserFormSchema, toPatchUserBody } from "./edit-user-schema";

describe("editUserFormSchema", () => {
  it("allows empty password and rejects short non-empty passwords", () => {
    expect(
      editUserFormSchema.safeParse({
        display_name: "A",
        disabled: false,
        password: "",
        is_super_admin: false,
      }).success,
    ).toBe(true);
    expect(
      editUserFormSchema.safeParse({
        display_name: "A",
        disabled: false,
        password: "short",
        is_super_admin: false,
      }).success,
    ).toBe(false);
  });
});

describe("toPatchUserBody", () => {
  it("sends only changed fields and respects allowSensitive", () => {
    expect(
      toPatchUserBody(
        {
          display_name: "New",
          disabled: true,
          password: "password12",
          is_super_admin: true,
        },
        {
          allowSensitive: false,
          original: {
            display_name: "Old",
            disabled: false,
            is_super_admin: false,
          },
        },
      ),
    ).toEqual({ display_name: "New" });

    expect(
      toPatchUserBody(
        {
          display_name: "Old",
          disabled: true,
          password: "password12",
          is_super_admin: true,
        },
        {
          allowSensitive: true,
          original: {
            display_name: "Old",
            disabled: false,
            is_super_admin: false,
          },
        },
      ),
    ).toEqual({
      disabled: true,
      password: "password12",
      is_super_admin: true,
    });
  });
});
