import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";

import { FieldRulesTab } from "./field-rules-tab";
import { RequiredToggle } from "./required-toggle";
import { copy } from "@/shared/copy";
import { server } from "../../../../../tests/msw/server";
import {
  makeFieldRule,
  makeRule,
  makeRulesState,
  rulesAndViewsHandlers,
} from "../../../../../tests/msw/rules-fixtures";
import {
  makeEditorState,
  makeTableField,
  standardEditorHandlers,
} from "../../../../../tests/msw/standard-fixtures";

const linkCopy = copy.rules.link;

function renderTab(field = makeTableField({ id: "TFD-1", is_id: false })) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <FieldRulesTab field={field} catalogId="CAT-TEST-1" isEditable />
      <RequiredToggle field={field} catalogId="CAT-TEST-1" isEditable />
    </QueryClientProvider>,
  );
}

function attachButton(section: "check" | "fill") {
  return screen.findByRole("button", {
    name: `${linkCopy.attach}: ${linkCopy[section]}`,
  });
}

afterEach(() => {
  cleanup();
});

describe("field rules + required", () => {
  it("shows system rows without controls and a required switch", async () => {
    const editor = makeEditorState({
      fields: [makeTableField({ id: "TFD-1", fill_mode: "options" })],
    });
    server.use(
      ...standardEditorHandlers(editor),
      ...rulesAndViewsHandlers(makeRulesState()),
    );

    renderTab(
      makeTableField({
        id: "TFD-1",
        fill_mode: "options",
        data_type: "text",
        is_id: false,
      }),
    );

    expect(
      await screen.findByText(copy.rules.systemChecks.typing),
    ).toBeInTheDocument();
    expect(
      screen.getByText(copy.rules.systemChecks.hierarchy),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: copy.rules.systemChecks.typing }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("switch", { name: copy.standard.required.label }),
    ).toBeInTheDocument();
  });

  it("lists only check rules that fit the field type in the attach picker", async () => {
    const state = makeRulesState({
      rules: [
        makeRule({
          id: "RUL-TEXT",
          name: "Text only",
          type: "regex",
          applicable_types: ["text"],
        }),
        makeRule({
          id: "RUL-WKT",
          name: "WKT only",
          type: "regex",
          applicable_types: ["wkt"],
        }),
      ],
    });
    server.use(
      ...standardEditorHandlers(makeEditorState({})),
      ...rulesAndViewsHandlers(state),
    );
    const user = userEvent.setup();
    renderTab(makeTableField({ id: "TFD-1", data_type: "text", is_id: false }));

    await user.click(await attachButton("check"));

    expect(
      await screen.findByRole("option", { name: "Text only" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("option", { name: "WKT only" }),
    ).not.toBeInTheDocument();
  });

  it("adds an inline fill with a fixed value", async () => {
    const state = makeRulesState();
    server.use(
      ...standardEditorHandlers(makeEditorState({})),
      ...rulesAndViewsHandlers(state),
    );
    const user = userEvent.setup();
    renderTab(makeTableField({ id: "TFD-1", data_type: "text", is_id: false }));

    await user.click(await attachButton("fill"));
    await user.selectOptions(
      screen.getByRole("combobox", { name: linkCopy.mode }),
      "inline",
    );
    await user.type(
      screen.getByRole("textbox", { name: linkCopy.sourceParams.value }),
      "active",
    );
    await user.click(
      screen.getByRole("button", { name: linkCopy.confirmAttach }),
    );

    await waitFor(() => {
      expect(state.fieldRules).toHaveLength(1);
    });
    expect(state.fieldRules[0]).toMatchObject({
      table_field_id: "TFD-1",
      action: "fill",
      source_kind: "fixed",
      params: { value: "active" },
      write_mode: "only_empty",
    });
  });

  it("asks for a value before adding an inline fill", async () => {
    const state = makeRulesState();
    server.use(
      ...standardEditorHandlers(makeEditorState({})),
      ...rulesAndViewsHandlers(state),
    );
    const user = userEvent.setup();
    renderTab(makeTableField({ id: "TFD-1", data_type: "text", is_id: false }));

    await user.click(await attachButton("fill"));
    await user.selectOptions(
      screen.getByRole("combobox", { name: linkCopy.mode }),
      "inline",
    );
    await user.click(
      screen.getByRole("button", { name: linkCopy.confirmAttach }),
    );

    expect(await screen.findByRole("alert")).toHaveTextContent(
      linkCopy.paramRequired,
    );
    expect(state.fieldRules).toHaveLength(0);
  });

  it("turns the required switch into a check link of the shared required rule", async () => {
    const state = makeRulesState();
    server.use(
      ...standardEditorHandlers(makeEditorState({})),
      ...rulesAndViewsHandlers(state),
    );
    const user = userEvent.setup();
    renderTab(makeTableField({ id: "TFD-1", data_type: "text", is_id: false }));

    await user.click(
      await screen.findByRole("switch", {
        name: copy.standard.required.label,
      }),
    );

    await waitFor(() => {
      expect(state.fieldRules).toHaveLength(1);
    });
    expect(state.fieldRules[0]).toMatchObject({
      action: "check",
      rule_id: "RUL-REQ",
      severity: "error",
    });
  });

  it("marks a rule link that no longer fits the field type", async () => {
    const state = makeRulesState({
      rules: [
        makeRule({
          id: "RUL-NUM",
          name: "Numbers only",
          type: "range",
          applicable_types: ["short"],
        }),
      ],
      fieldRules: [
        makeFieldRule({
          id: "FRL-1",
          table_field_id: "TFD-1",
          rule_id: "RUL-NUM",
        }),
      ],
    });
    server.use(
      ...standardEditorHandlers(makeEditorState({})),
      ...rulesAndViewsHandlers(state),
    );
    renderTab(makeTableField({ id: "TFD-1", data_type: "text", is_id: false }));

    expect(await screen.findByText("Numbers only")).toBeInTheDocument();
    expect(screen.getByText(linkCopy.incompatible)).toBeInTheDocument();
  });

  it("says a range without bounds checks nothing, then previews its message once a bound is set", async () => {
    const state = makeRulesState({
      rules: [
        makeRule({
          id: "RUL-RANGE",
          name: "Range",
          type: "range",
          applicable_types: ["short"],
        }),
      ],
      fieldRules: [
        makeFieldRule({
          id: "FRL-1",
          table_field_id: "TFD-1",
          rule_id: "RUL-RANGE",
        }),
      ],
    });
    server.use(
      ...standardEditorHandlers(makeEditorState({})),
      ...rulesAndViewsHandlers(state),
    );
    renderTab(
      makeTableField({ id: "TFD-1", data_type: "short", is_id: false }),
    );
    const user = userEvent.setup();

    expect(await screen.findByRole("alert")).toHaveTextContent(
      linkCopy.paramsMissing.range,
    );
    expect(
      screen.getByRole("button", { name: linkCopy.saveLink }),
    ).toBeDisabled();

    await user.type(screen.getByLabelText(linkCopy.paramsMax), "40");

    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.getByText(linkCopy.preview)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: linkCopy.saveLink }),
    ).toBeEnabled();
  });

  it("takes dates for a date field's range, and refuses a start after the end", async () => {
    const state = makeRulesState({
      rules: [
        makeRule({
          id: "RUL-RANGE",
          name: "Range",
          type: "range",
          applicable_types: ["date"],
        }),
      ],
      fieldRules: [
        makeFieldRule({
          id: "FRL-1",
          table_field_id: "TFD-1",
          rule_id: "RUL-RANGE",
        }),
      ],
    });
    server.use(
      ...standardEditorHandlers(makeEditorState({})),
      ...rulesAndViewsHandlers(state),
    );
    renderTab(makeTableField({ id: "TFD-1", data_type: "date", is_id: false }));
    const user = userEvent.setup();

    expect(await screen.findByRole("alert")).toHaveTextContent(
      linkCopy.paramsMissing.rangeDate,
    );
    const from = screen.getByLabelText(linkCopy.paramsMinDate);
    const to = screen.getByLabelText(linkCopy.paramsMaxDate);
    expect(from).toHaveAttribute("type", "date");

    await user.type(from, "2025-01-01");
    await user.type(to, "2024-12-31");
    expect(screen.getByRole("alert")).toHaveTextContent(
      linkCopy.paramsMissing.rangeDateOrder,
    );
    expect(
      screen.getByRole("button", { name: linkCopy.saveLink }),
    ).toBeDisabled();

    await user.clear(from);
    await user.type(from, "2020-01-01");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.getByText(/2025-01-01/)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: linkCopy.saveLink }),
    ).toBeEnabled();
  });
});
