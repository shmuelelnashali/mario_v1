"use client";

import { useState } from "react";

import {
  minimumFor,
  TARGET_STORAGE_KEY,
  toTypeParamsSchema,
  type TypeParamProperty,
} from "../lib/type-params-schema";
import { copy } from "@/shared/copy";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/shared/ui/collapsible";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { NativeSelect } from "@/shared/ui/native-select";
import { Switch } from "@/shared/ui/switch";
import { Textarea } from "@/shared/ui/textarea";

export type TypeParamsValue = Record<string, unknown>;

type TypeParamsFormProps = {
  /** JSON Schema of `type_params` for the chosen data type (from the catalog). */
  schema: Record<string, unknown> | undefined;
  value: TypeParamsValue;
  onChange: (next: TypeParamsValue) => void;
  isDisabled?: boolean;
  /** Server / form error text per param key. */
  errors?: Readonly<Record<string, string>>;
  idPrefix?: string;
};

type ParamControlProps = {
  id: string;
  name: string;
  property: TypeParamProperty;
  value: unknown;
  disabled: boolean;
  onChange: (value: unknown) => void;
};

const labels: Record<string, string> = copy.standard.editor.typeParams;
const geometryLabels: Record<string, string> =
  copy.standard.editor.geometryTypes;

function withParam(
  current: TypeParamsValue,
  name: string,
  next: unknown,
): TypeParamsValue {
  const rest = Object.fromEntries(
    Object.entries(current).filter(([key]) => key !== name),
  );
  return next === undefined ? rest : { ...rest, [name]: next };
}

function NumberParam({
  id,
  name,
  property,
  value,
  disabled,
  onChange,
}: ParamControlProps) {
  return (
    <Input
      dir="ltr"
      disabled={disabled}
      id={id}
      min={minimumFor(property)}
      name={name}
      onChange={(event) =>
        onChange(
          event.target.value === "" ? undefined : Number(event.target.value),
        )
      }
      type="number"
      value={typeof value === "number" ? value : ""}
    />
  );
}

function BooleanParam({
  id,
  property,
  value,
  disabled,
  onChange,
}: ParamControlProps) {
  const isChecked =
    typeof value === "boolean" ? value : property.default === true;
  return (
    <Switch
      checked={isChecked}
      disabled={disabled}
      id={id}
      onCheckedChange={onChange}
    />
  );
}

function EnumParam({
  id,
  property,
  value,
  disabled,
  onChange,
}: ParamControlProps) {
  const fallback = typeof property.default === "string" ? property.default : "";
  const current = typeof value === "string" ? value : fallback;
  return (
    <NativeSelect
      disabled={disabled}
      id={id}
      onChange={(event) => onChange(event.target.value)}
      value={current}
    >
      {(property.enum ?? []).map((option) => (
        <option key={option} value={option}>
          {geometryLabels[option] ?? option}
        </option>
      ))}
    </NativeSelect>
  );
}

function StringParam({
  id,
  name,
  value,
  disabled,
  onChange,
}: ParamControlProps) {
  return (
    <Input
      disabled={disabled}
      id={id}
      name={name}
      onChange={(event) =>
        onChange(event.target.value === "" ? undefined : event.target.value)
      }
      value={typeof value === "string" ? value : ""}
    />
  );
}

function ParamControl(props: ParamControlProps) {
  const { property } = props;
  if (property.enum) return <EnumParam {...props} />;
  if (property.type === "boolean") return <BooleanParam {...props} />;
  if (property.type === "integer" || property.type === "number") {
    return <NumberParam {...props} />;
  }
  return <StringParam {...props} />;
}

function TargetStorageParam(props: {
  id: string;
  value: unknown;
  isDisabled: boolean;
  onChange: (value: unknown) => void;
}) {
  const { id, value, isDisabled, onChange } = props;
  const [text, setText] = useState(
    value === undefined ? "" : JSON.stringify(value, null, 2),
  );
  const [hasParseError, setHasParseError] = useState(false);

  function commit(next: string) {
    setText(next);
    if (next.trim() === "") {
      setHasParseError(false);
      onChange(undefined);
      return;
    }
    try {
      const parsed: unknown = JSON.parse(next);
      const isObject =
        typeof parsed === "object" && parsed !== null && !Array.isArray(parsed);
      setHasParseError(!isObject);
      if (isObject) onChange(parsed);
    } catch {
      setHasParseError(true);
    }
  }

  return (
    <Collapsible>
      <CollapsibleTrigger className="text-sm font-medium underline-offset-4 hover:underline">
        {labels[TARGET_STORAGE_KEY]}
      </CollapsibleTrigger>
      <CollapsibleContent className="mt-2 flex flex-col gap-1.5">
        <p className="text-muted-foreground text-xs">
          {copy.standard.editor.typeParams.targetStorageHint}
        </p>
        <Textarea
          aria-invalid={hasParseError}
          aria-label={labels[TARGET_STORAGE_KEY]}
          dir="ltr"
          disabled={isDisabled}
          id={id}
          onChange={(event) => commit(event.target.value)}
          value={text}
        />
        {hasParseError ? (
          <p className="text-destructive text-sm" role="alert">
            {copy.standard.editor.typeParams.targetStorageInvalid}
          </p>
        ) : null}
      </CollapsibleContent>
    </Collapsible>
  );
}

/**
 * Generic `type_params` form built from the catalog's JSON Schema — no per-type code,
 * so a type or parameter added on the server appears here without a UI change.
 */
export function TypeParamsForm({
  schema,
  value,
  onChange,
  isDisabled = false,
  errors = {},
  idPrefix = "type-param",
}: TypeParamsFormProps) {
  const { properties } = toTypeParamsSchema(schema);
  const names = Object.keys(properties);
  const plainNames = names.filter((name) => name !== TARGET_STORAGE_KEY);

  return (
    <div className="flex flex-col gap-4">
      {plainNames.map((name) => {
        const id = `${idPrefix}-${name}`;
        const property = properties[name] ?? {};
        return (
          <div className="flex flex-col gap-1.5" key={name}>
            <Label htmlFor={id}>{labels[name] ?? name}</Label>
            <ParamControl
              disabled={isDisabled}
              id={id}
              name={name}
              onChange={(next) => onChange(withParam(value, name, next))}
              property={property}
              value={value[name]}
            />
            {errors[name] ? (
              <p className="text-destructive text-sm" role="alert">
                {errors[name]}
              </p>
            ) : null}
          </div>
        );
      })}
      {names.includes(TARGET_STORAGE_KEY) ? (
        <TargetStorageParam
          isDisabled={isDisabled}
          id={`${idPrefix}-${TARGET_STORAGE_KEY}`}
          onChange={(next) =>
            onChange(withParam(value, TARGET_STORAGE_KEY, next))
          }
          value={value[TARGET_STORAGE_KEY]}
        />
      ) : null}
    </div>
  );
}
