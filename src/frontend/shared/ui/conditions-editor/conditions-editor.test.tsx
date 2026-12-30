import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { type ConditionsV1 } from "@/shared/lib/conditions";
import { copy } from "@/shared/copy";

const { maxForTest } = vi.hoisted(() => ({ maxForTest: 2 }));

vi.mock("@/shared/lib/conditions", async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>();
  return {
    ...actual,
    MAX_CONDITIONS: maxForTest,
  };
});

import { ConditionsEditor } from "./conditions-editor";

afterEach(() => {
  cleanup();
});

describe("ConditionsEditor", () => {
  it("adds a row and keeps is_empty without a value field", async () => {
    const user = userEvent.setup();
    let value: ConditionsV1 = [];
    const onChange = vi.fn((next: ConditionsV1) => {
      value = next;
      rerender(<ConditionsEditor onChange={onChange} value={value} />);
    });
    const { rerender } = render(
      <ConditionsEditor onChange={onChange} value={value} />,
    );

    await user.click(screen.getByRole("button", { name: copy.conditions.add }));
    expect(onChange).toHaveBeenLastCalledWith([
      { on: "", op: "equals", value: "" },
    ]);

    await user.selectOptions(
      screen.getByLabelText(copy.conditions.op),
      "is_empty",
    );
    expect(value[0]?.op).toBe("is_empty");
    expect(
      screen.queryByLabelText(copy.conditions.value),
    ).not.toBeInTheDocument();
  });

  it("asks for two bounds for between and keeps them as min|max", async () => {
    const user = userEvent.setup();
    let value: ConditionsV1 = [{ on: "width", op: "between", value: "" }];
    const onChange = vi.fn((next: ConditionsV1) => {
      value = next;
      rerender(<ConditionsEditor onChange={onChange} value={value} />);
    });
    const { rerender } = render(
      <ConditionsEditor onChange={onChange} value={value} />,
    );

    await user.type(screen.getByLabelText(copy.conditions.min), "4");
    await user.type(screen.getByLabelText(copy.conditions.max), "12");

    expect(value[0]?.value).toBe("4|12");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("says when an order value is neither a number nor a date", () => {
    render(
      <ConditionsEditor
        onChange={vi.fn()}
        value={[{ on: "floors", op: "gt", value: "many" }]}
      />,
    );
    expect(screen.getByRole("alert")).toHaveTextContent(
      copy.conditions.valueProblems.notComparable,
    );
    expect(screen.getByText(copy.conditions.orderHint)).toBeInTheDocument();
  });

  it("says when between's start is after its end", () => {
    render(
      <ConditionsEditor
        onChange={vi.fn()}
        value={[{ on: "built", op: "between", value: "2024-12-31|2024-01-01" }]}
      />,
    );
    expect(screen.getByRole("alert")).toHaveTextContent(
      copy.conditions.valueProblems.between,
    );
  });

  it("stops adding after the max length", () => {
    const value: ConditionsV1 = Array.from({ length: maxForTest }, () => ({
      on: "field_a",
      op: "equals" as const,
      value: "x",
    }));
    const onChange = vi.fn();
    render(<ConditionsEditor onChange={onChange} value={value} />);

    const add = screen.getByRole("button", { name: copy.conditions.add });
    expect(add).toBeDisabled();
    expect(screen.getByText(copy.conditions.maxReached)).toBeInTheDocument();
  });

  it("uses onOptions for the field picker when provided", async () => {
    const user = userEvent.setup();
    let value: ConditionsV1 = [{ on: "a", op: "equals", value: "1" }];
    const onChange = vi.fn((next: ConditionsV1) => {
      value = next;
      rerender(
        <ConditionsEditor
          onChange={onChange}
          onOptions={[
            { value: "a", label: "Field A" },
            { value: "b", label: "Field B" },
          ]}
          value={value}
        />,
      );
    });
    const { rerender } = render(
      <ConditionsEditor
        onChange={onChange}
        onOptions={[
          { value: "a", label: "Field A" },
          { value: "b", label: "Field B" },
        ]}
        value={value}
      />,
    );

    await user.selectOptions(screen.getByLabelText(copy.conditions.on), "b");
    expect(value[0]?.on).toBe("b");
  });
});
