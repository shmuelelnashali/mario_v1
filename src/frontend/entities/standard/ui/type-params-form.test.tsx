import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, describe, expect, it } from "vitest";

import { TypeParamsForm, type TypeParamsValue } from "./type-params-form";
import { copy } from "@/shared/copy";
import { makeFieldTypesOptions } from "../../../../../tests/msw/standard-fixtures";

afterEach(cleanup);

const fieldTypes = makeFieldTypesOptions();
const labels = copy.standard.editor.typeParams;

function Harness(props: {
  schema: Record<string, unknown> | undefined;
  initial?: TypeParamsValue;
  onValue?: (value: TypeParamsValue) => void;
}) {
  const [value, setValue] = useState<TypeParamsValue>(props.initial ?? {});
  return (
    <TypeParamsForm
      onChange={(next) => {
        setValue(next);
        props.onValue?.(next);
      }}
      schema={props.schema}
      value={value}
    />
  );
}

describe("TypeParamsForm", () => {
  it("renders an integer input with the schema bound and writes a number", async () => {
    let latest: TypeParamsValue = {};
    const user = userEvent.setup();
    render(
      <Harness
        onValue={(value) => (latest = value)}
        schema={fieldTypes.type_params_schema.text}
      />,
    );

    const input = screen.getByLabelText(labels.max_length);
    expect(input).toHaveAttribute("min", "1");
    await user.type(input, "50");
    expect(latest).toEqual({ max_length: 50 });

    await user.clear(input);
    expect(latest).toEqual({});
  });

  it("renders a switch for booleans and a select for closed value sets", async () => {
    let latest: TypeParamsValue = {};
    const user = userEvent.setup();
    const { rerender } = render(
      <Harness
        onValue={(value) => (latest = value)}
        schema={fieldTypes.type_params_schema.date}
      />,
    );
    await user.click(screen.getByRole("switch", { name: labels.with_time }));
    expect(latest).toEqual({ with_time: true });

    rerender(
      <Harness
        onValue={(value) => (latest = value)}
        schema={fieldTypes.type_params_schema.wkt}
      />,
    );
    await user.selectOptions(
      screen.getByLabelText(labels.geometry_type),
      copy.standard.editor.geometryTypes.line,
    );
    expect(latest).toMatchObject({ geometry_type: "line" });
  });

  it("builds a form for a type the UI has never seen, without code changes", () => {
    render(
      <Harness
        schema={{
          type: "object",
          properties: {
            brand_new_param: { type: "integer", minimum: 5 },
            mode: { type: "string", enum: ["fast", "slow"], default: "fast" },
          },
        }}
      />,
    );
    expect(screen.getByLabelText("brand_new_param")).toHaveAttribute(
      "min",
      "5",
    );
    expect(screen.getByLabelText("mode")).toHaveValue("fast");
  });

  it("keeps target_storage as a collapsed JSON area and rejects non-objects", async () => {
    let latest: TypeParamsValue = {};
    const user = userEvent.setup();
    render(
      <Harness
        onValue={(value) => (latest = value)}
        schema={fieldTypes.type_params_schema.guid}
      />,
    );

    expect(
      screen.queryByLabelText(labels.target_storage),
    ).not.toBeInTheDocument();
    await user.click(
      screen.getByRole("button", { name: labels.target_storage }),
    );
    const area = screen.getByLabelText(labels.target_storage);
    await user.click(area);
    await user.paste('{"column":"x"}');
    expect(latest).toEqual({ target_storage: { column: "x" } });

    await user.clear(area);
    await user.click(area);
    await user.paste("[1]");
    expect(await screen.findByRole("alert")).toHaveTextContent(
      labels.targetStorageInvalid,
    );
  });

  it("renders nothing for a missing schema and disables controls on request", () => {
    const { container } = render(
      <TypeParamsForm
        onChange={() => undefined}
        schema={undefined}
        value={{}}
      />,
    );
    expect(container.querySelectorAll("input")).toHaveLength(0);
    cleanup();
    render(
      <TypeParamsForm
        isDisabled
        onChange={() => undefined}
        schema={fieldTypes.type_params_schema.text}
        value={{}}
      />,
    );
    expect(screen.getByLabelText(labels.max_length)).toBeDisabled();
  });
});
