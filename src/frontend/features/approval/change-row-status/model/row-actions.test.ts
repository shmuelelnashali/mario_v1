import { describe, expect, it } from "vitest";

import { rowActions } from "./row-actions";

const editor = { canEdit: true, canApprove: false };
const lead = { canEdit: false, canApprove: true };
const both = { canEdit: true, canApprove: true };

const on = (...actions: string[]) =>
  actions.map((action) => ({ action, isEnabled: true }));
const sendDisabled = [{ action: "send", isEnabled: false }];

describe("rowActions", () => {
  it.each([
    { status: "untagged", forEditor: sendDisabled, forLead: [] },
    { status: "tagged", forEditor: sendDisabled, forLead: [] },
    { status: null, forEditor: sendDisabled, forLead: [] },
    { status: "ready", forEditor: on("send"), forLead: [] },
    { status: "returned", forEditor: on("send"), forLead: [] },
    {
      status: "sent",
      forEditor: on("withdraw"),
      forLead: on("approve", "return"),
    },
    { status: "approved", forEditor: [], forLead: on("reopen") },
  ])("offers the next steps of a $status row", (row) => {
    expect(rowActions(row.status, editor)).toEqual(row.forEditor);
    expect(rowActions(row.status, lead)).toEqual(row.forLead);
  });

  it("gives the team lead's steps to whoever may do both", () => {
    expect(rowActions("ready", both)).toEqual(on("send"));
    expect(rowActions("sent", both)).toEqual(on("approve", "return"));
  });
});
