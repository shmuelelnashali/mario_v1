import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http } from "msw";
import { afterEach, describe, expect, it } from "vitest";

import { HierarchyPreview } from "./hierarchy-preview";
import type { TableField } from "../api/table-fields-api";
import {
  makeEditorState,
  makeNode,
  makeTableField,
  makeValue,
  standardEditorHandlers,
} from "../../../../../tests/msw/standard-fixtures";
import { server } from "../../../../../tests/msw/server";

afterEach(cleanup);

const cat = makeTableField({ id: "CAT", fill_mode: "options" });
const ess = makeTableField({
  id: "ESS",
  fill_mode: "options",
  parent_field_id: "CAT",
});
const sub = makeTableField({
  id: "SUB",
  fill_mode: "options",
  parent_field_id: "ESS",
});
const chain: TableField[] = [cat, ess, sub];

const values = [
  makeValue({
    id: "v-road",
    code: "road",
    table_field_id: "CAT",
    label_he: "Road",
  }),
  makeValue({
    id: "v-rail",
    code: "rail",
    table_field_id: "CAT",
    label_he: "Rail",
  }),
  makeValue({
    id: "v-main",
    code: "main",
    table_field_id: "ESS",
    label_he: "Main",
  }),
  makeValue({
    id: "v-spur",
    code: "spur",
    table_field_id: "ESS",
    label_he: "Spur",
  }),
  makeValue({
    id: "v-float",
    code: "float",
    table_field_id: "ESS",
    label_he: "Floating",
  }),
  makeValue({
    id: "v-lane",
    code: "lane",
    table_field_id: "SUB",
    label_he: "Lane",
  }),
  makeValue({
    id: "v-shoulder",
    code: "shoulder",
    table_field_id: "SUB",
    label_he: "Shoulder",
  }),
];
const nodes = [
  makeNode({ id: "n-road", value_id: "v-road", table_field_id: "CAT" }),
  makeNode({ id: "n-rail", value_id: "v-rail", table_field_id: "CAT" }),
  // "Main" sits under both Road and Rail; "Spur" only under Rail.
  makeNode({
    id: "n-main-road",
    value_id: "v-main",
    table_field_id: "ESS",
    parent_node_id: "n-road",
  }),
  makeNode({
    id: "n-main-rail",
    value_id: "v-main",
    table_field_id: "ESS",
    parent_node_id: "n-rail",
  }),
  makeNode({
    id: "n-spur",
    value_id: "v-spur",
    table_field_id: "ESS",
    parent_node_id: "n-rail",
  }),
  makeNode({ id: "n-float", value_id: "v-float", table_field_id: "ESS" }),
  makeNode({
    id: "n-lane",
    value_id: "v-lane",
    table_field_id: "SUB",
    parent_node_id: "n-main-road",
  }),
  makeNode({
    id: "n-shoulder",
    value_id: "v-shoulder",
    table_field_id: "SUB",
    parent_node_id: "n-main-rail",
  }),
];

function renderPreview() {
  const writes: string[] = [];
  server.use(
    ...standardEditorHandlers(
      makeEditorState({ fields: chain, values, nodes }),
    ),
    // Any write would be a bug in a read-only preview.
    http.all("*", ({ request }) => {
      if (request.method !== "GET") writes.push(request.method);
      return undefined;
    }),
  );
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  render(
    <QueryClientProvider client={queryClient}>
      <HierarchyPreview
        chain={chain}
        catalogId="CAT-TEST-1"
        labelFor={(field) => field.id}
      />
    </QueryClientProvider>,
  );
  return writes;
}

function optionLabels(select: HTMLElement): string[] {
  return Array.from(select.querySelectorAll("option")).map(
    (option) => option.textContent ?? "",
  );
}

describe("HierarchyPreview", () => {
  it("shows every value (floating included) while the parent is empty", async () => {
    renderPreview();
    const essence = await screen.findByLabelText("ESS");
    await waitFor(() => {
      expect(optionLabels(essence)).toContain("Floating");
    });
    expect(optionLabels(essence)).toEqual(
      expect.arrayContaining(["Main", "Spur", "Floating"]),
    );
  });

  it("narrows a child by the chosen parent and lists a shared value under each parent", async () => {
    const user = userEvent.setup();
    renderPreview();
    const category = await screen.findByLabelText("CAT");
    await waitFor(() => expect(optionLabels(category)).toContain("Road"));

    await user.selectOptions(category, "Road");
    const essence = screen.getByLabelText("ESS");
    expect(optionLabels(essence)).toEqual(["— ללא בחירה —", "Main"]);

    await user.selectOptions(category, "Rail");
    expect(optionLabels(screen.getByLabelText("ESS"))).toEqual([
      "— ללא בחירה —",
      "Main",
      "Spur",
    ]);
  });

  it("clears the levels below when a higher level changes, and never writes", async () => {
    const user = userEvent.setup();
    const writes = renderPreview();
    const category = await screen.findByLabelText("CAT");
    await waitFor(() => expect(optionLabels(category)).toContain("Road"));

    await user.selectOptions(category, "Road");
    await user.selectOptions(screen.getByLabelText("ESS"), "Main");
    await user.selectOptions(screen.getByLabelText("SUB"), "Lane");
    expect(screen.getByLabelText("SUB")).toHaveValue("v-lane");

    await user.selectOptions(category, "Rail");
    expect(screen.getByLabelText("ESS")).toHaveValue("");
    expect(screen.getByLabelText("SUB")).toHaveValue("");
    expect(writes).toEqual([]);
  });

  it("narrows the third level by the chosen second-level value, as the server `optionsFor` does (parent value only)", async () => {
    const user = userEvent.setup();
    renderPreview();
    const category = await screen.findByLabelText("CAT");
    await waitFor(() => expect(optionLabels(category)).toContain("Road"));

    await user.selectOptions(category, "Rail");
    await user.selectOptions(screen.getByLabelText("ESS"), "Main");
    // "Main" sits under Road and Rail, so both of its children are offered.
    expect(optionLabels(screen.getByLabelText("SUB"))).toEqual([
      "— ללא בחירה —",
      "Lane",
      "Shoulder",
    ]);
    await user.selectOptions(screen.getByLabelText("ESS"), "Spur");
    expect(optionLabels(screen.getByLabelText("SUB"))).toEqual([
      "— ללא בחירה —",
    ]);
  });
});
