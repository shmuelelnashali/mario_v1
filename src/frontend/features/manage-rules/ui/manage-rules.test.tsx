import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactElement } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { RuleCardActions } from "./rule-card-actions";
import { RuleForm } from "./rule-form";
import { copy } from "@/shared/copy";
import { server } from "../../../../../tests/msw/server";
import {
  makeFillRule,
  makeRule,
  makeRulesState,
  rulesAndViewsHandlers,
} from "../../../../../tests/msw/rules-fixtures";

function renderWithClient(ui: ReactElement) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>{ui}</QueryClientProvider>,
  );
}

afterEach(() => {
  cleanup();
});

describe("RuleForm", () => {
  it("requires a transform for transform checks", async () => {
    server.use(...rulesAndViewsHandlers(makeRulesState()));
    const user = userEvent.setup();
    const onSaved = vi.fn();
    renderWithClient(
      <RuleForm action="check" onCancel={() => undefined} onSaved={onSaved} />,
    );

    await user.type(
      screen.getByRole("textbox", { name: copy.rules.name }),
      "Custom check",
    );
    await user.selectOptions(
      screen.getByRole("combobox", { name: copy.rules.type }),
      "transform",
    );
    await user.click(screen.getByRole("button", { name: copy.rules.save }));

    expect(
      await screen.findByText(copy.rules.transformRequired),
    ).toBeInTheDocument();
    expect(onSaved).not.toHaveBeenCalled();
  });

  it("requires at least one applicable type for a regex check", async () => {
    server.use(...rulesAndViewsHandlers(makeRulesState()));
    const user = userEvent.setup();
    renderWithClient(
      <RuleForm
        action="check"
        onCancel={() => undefined}
        onSaved={() => undefined}
      />,
    );

    await user.type(
      screen.getByRole("textbox", { name: copy.rules.name }),
      "Phone",
    );
    await user.selectOptions(
      screen.getByRole("combobox", { name: copy.rules.type }),
      "regex",
    );
    for (const checkbox of screen.getAllByRole("checkbox")) {
      if ((checkbox as HTMLInputElement).checked) {
        await user.click(checkbox);
      }
    }
    await user.click(screen.getByRole("button", { name: copy.rules.save }));

    expect(
      await screen.findByText(copy.rules.applicableTypesRequired),
    ).toBeInTheDocument();
  });

  it("saves a regex check with its default pattern and types", async () => {
    const state = makeRulesState();
    server.use(...rulesAndViewsHandlers(state));
    const user = userEvent.setup();
    const onSaved = vi.fn();
    renderWithClient(
      <RuleForm action="check" onCancel={() => undefined} onSaved={onSaved} />,
    );

    await user.type(
      screen.getByRole("textbox", { name: copy.rules.name }),
      "Phone",
    );
    await user.selectOptions(
      screen.getByRole("combobox", { name: copy.rules.type }),
      "regex",
    );
    await user.type(
      screen.getByRole("textbox", { name: copy.rules.link.paramsPattern }),
      "^9+$",
    );
    await user.click(screen.getByRole("button", { name: copy.rules.save }));

    await waitFor(() => {
      expect(onSaved).toHaveBeenCalled();
    });
    expect(state.rules.at(-1)).toMatchObject({
      name: "Phone",
      action: "check",
      type: "regex",
      default_params: { pattern: "^9+$" },
      applicable_types: ["text"],
    });
  });

  it("explains that a fill's field types are derived from the transform", () => {
    server.use(...rulesAndViewsHandlers(makeRulesState()));
    renderWithClient(
      <RuleForm
        action="fill"
        onCancel={() => undefined}
        onSaved={() => undefined}
      />,
    );

    expect(
      screen.getByText(copy.rules.applicableTypesDerived),
    ).toBeInTheDocument();
    expect(screen.queryAllByRole("checkbox")).toHaveLength(0);
    expect(
      screen.queryByRole("combobox", { name: copy.rules.type }),
    ).not.toBeInTheDocument();
  });
});

describe("RuleCardActions", () => {
  it("offers copy-as-new when the user cannot edit in place", async () => {
    server.use(...rulesAndViewsHandlers(makeRulesState()));
    const user = userEvent.setup();
    const onCopied = vi.fn();
    renderWithClient(
      <RuleCardActions
        canCreate
        canEdit={false}
        onCopied={onCopied}
        onDeleted={() => undefined}
        onEdit={() => undefined}
        rule={makeFillRule()}
      />,
    );

    expect(
      screen.queryByRole("button", { name: copy.common.edit }),
    ).not.toBeInTheDocument();
    await user.click(
      screen.getByRole("button", { name: copy.rules.copyAsNew }),
    );
    await waitFor(() => {
      expect(onCopied).toHaveBeenCalled();
    });
  });

  it("does not offer to copy the shared required rule", () => {
    server.use(...rulesAndViewsHandlers(makeRulesState()));
    renderWithClient(
      <RuleCardActions
        canCreate
        canEdit
        onCopied={() => undefined}
        onDeleted={() => undefined}
        onEdit={() => undefined}
        rule={makeRule()}
      />,
    );

    expect(
      screen.queryByRole("button", { name: copy.rules.copyAsNew }),
    ).not.toBeInTheDocument();
  });
});
