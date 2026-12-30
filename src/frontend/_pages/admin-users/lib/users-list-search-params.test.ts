import { describe, expect, it } from "vitest";

import {
  replaceUsersSearchParam,
  toggleUsersSearchMultiParam,
  usersListQueryFromSearchParams,
} from "./users-list-search-params";

describe("usersListQueryFromSearchParams", () => {
  it("reads free-text search, sort and multi filters", () => {
    const params = new URLSearchParams(
      "q=dana&sort=email&order=desc&team_id=TEM-A&team_id=TEM-B&particular_action=upload&is_super_admin=true&disabled=false",
    );
    expect(usersListQueryFromSearchParams(params)).toEqual({
      q: "dana",
      sort: "email",
      order: "desc",
      team_id: ["TEM-A", "TEM-B"],
      particular_action: ["upload"],
      global_action: undefined,
      is_super_admin: true,
      disabled: false,
    });
  });

  it("ignores unknown sort and empty q", () => {
    expect(
      usersListQueryFromSearchParams(new URLSearchParams("q=%20&sort=nope")),
    ).toEqual({
      q: undefined,
      sort: undefined,
      order: undefined,
      team_id: undefined,
      particular_action: undefined,
      global_action: undefined,
      is_super_admin: undefined,
      disabled: undefined,
    });
  });
});

describe("replaceUsersSearchParam", () => {
  it("sets and clears a key without losing others", () => {
    const base = new URLSearchParams("team_id=TEM-A&q=old");
    expect(replaceUsersSearchParam(base, "q", "new").toString()).toBe(
      "team_id=TEM-A&q=new",
    );
    expect(replaceUsersSearchParam(base, "q", null).toString()).toBe(
      "team_id=TEM-A",
    );
  });
});

describe("toggleUsersSearchMultiParam", () => {
  it("adds and removes repeated keys", () => {
    const base = new URLSearchParams("particular_action=upload");
    expect(
      toggleUsersSearchMultiParam(base, "particular_action", "publish").getAll(
        "particular_action",
      ),
    ).toEqual(["upload", "publish"]);
    expect(
      toggleUsersSearchMultiParam(base, "particular_action", "upload").getAll(
        "particular_action",
      ),
    ).toEqual([]);
  });
});
