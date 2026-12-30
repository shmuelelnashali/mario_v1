"use client";

import { useState } from "react";

import { issueMessage } from "@/entities/dataset";
import type {
  FieldRule,
  PatchFieldRuleBody,
  Rule,
  TableField,
} from "@/entities/standard";
import { copy } from "@/shared/copy";
import type { ConditionsV1 } from "@/shared/lib/conditions";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import { ConditionsEditor } from "@/shared/ui/conditions-editor";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { NativeSelect } from "@/shared/ui/native-select";
import { Switch } from "@/shared/ui/switch";
import { Textarea } from "@/shared/ui/textarea";

import { checkParamsProblem, previewIssue } from "../lib/check-params";

const linkCopy = copy.rules.link;

type ParamDef = {
  key: string;
  label: string;
  /** `lines`: a list, one value per line; `date` / `datetime-local`: kept as text. */
  input: "text" | "number" | "bool" | "lines" | "date" | "datetime-local";
  isLtr?: boolean;
  placeholder?: string;
};

const FILL_PARAMS: Record<string, ParamDef> = {
  fixed: { key: "value", label: linkCopy.sourceParams.value, input: "text" },
  list_value: { key: "code", label: linkCopy.sourceParams.code, input: "text" },
  field: {
    key: "field_key",
    label: linkCopy.sourceParams.field_key,
    input: "text",
    isLtr: true,
  },
  raw_field: {
    key: "column",
    label: linkCopy.sourceParams.column,
    input: "text",
  },
  bool: {
    key: "otherwise",
    label: linkCopy.sourceParams.otherwise,
    input: "bool",
  },
  rule: {
    key: "source_field",
    label: linkCopy.sourceParams.source_field,
    input: "text",
    isLtr: true,
  },
};

/** The message the grid shows instead of the default one (every check). */
const MESSAGE_PARAM: ParamDef = {
  key: "message",
  label: linkCopy.paramsMessage,
  input: "text",
  placeholder: linkCopy.paramsMessagePlaceholder,
};

const CHECK_PARAMS: Record<string, ParamDef[]> = {
  required: [MESSAGE_PARAM],
  unique: [MESSAGE_PARAM],
  range: [
    { key: "min", label: linkCopy.paramsMin, input: "number" },
    { key: "max", label: linkCopy.paramsMax, input: "number" },
    MESSAGE_PARAM,
  ],
  length: [
    { key: "min_length", label: linkCopy.paramsMinLength, input: "number" },
    { key: "max_length", label: linkCopy.paramsMaxLength, input: "number" },
    MESSAGE_PARAM,
  ],
  regex: [
    {
      key: "pattern",
      label: linkCopy.paramsPattern,
      input: "text",
      isLtr: true,
    },
    {
      key: "pattern_hint",
      label: linkCopy.paramsPatternHint,
      input: "text",
      placeholder: linkCopy.paramsPatternHintPlaceholder,
    },
    MESSAGE_PARAM,
  ],
  forbidden: [
    { key: "values", label: linkCopy.paramsForbidden, input: "lines" },
    MESSAGE_PARAM,
  ],
};

/** The field a link is on, as its params read it. */
type RuleField = Pick<TableField, "data_type" | "type_params">;

/** A date field's range takes dates (with a time when the field keeps one). */
function dateRangeParams(field: RuleField): ParamDef[] {
  const input =
    field.type_params.with_time === true ? "datetime-local" : "date";
  return [
    { key: "min", label: linkCopy.paramsMinDate, input, isLtr: true },
    { key: "max", label: linkCopy.paramsMaxDate, input, isLtr: true },
    MESSAGE_PARAM,
  ];
}

/** The params a link lets the author edit, by what it fills or checks. */
function paramDefs(
  link: FieldRule,
  rule: Rule | undefined,
  field: RuleField,
): ParamDef[] {
  if (link.action === "check") {
    if (rule?.type === "range" && field.data_type === "date") {
      return dateRangeParams(field);
    }
    return CHECK_PARAMS[rule?.type ?? ""] ?? [];
  }
  const def = FILL_PARAMS[link.source_kind ?? ""];
  return def ? [def] : [];
}

function paramText(value: unknown, fallback = ""): string {
  if (Array.isArray(value)) {
    return value.filter((item) => typeof item === "string").join("\n");
  }
  return typeof value === "string" || typeof value === "number"
    ? String(value)
    : fallback;
}

function paramValue(def: ParamDef, raw: string): unknown {
  if (def.input === "number") return Number(raw);
  if (def.input === "lines") {
    return raw
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean);
  }
  return raw;
}

function toParams(
  link: FieldRule,
  defs: ParamDef[],
  values: Record<string, string>,
): Record<string, unknown> {
  const params: Record<string, unknown> = { ...link.params };
  for (const def of defs) {
    const raw = values[def.key] ?? "";
    if (raw.trim() === "" && def.input !== "bool") {
      delete params[def.key];
    } else {
      params[def.key] = paramValue(def, raw);
    }
  }
  return params;
}

type CardState = {
  rank: string;
  isActive: boolean;
  writeMode: NonNullable<FieldRule["write_mode"]>;
  severity: NonNullable<FieldRule["severity"]>;
  params: Record<string, string>;
  conditions: ConditionsV1;
};

function initialState(link: FieldRule, defs: ParamDef[]): CardState {
  return {
    rank: String(link.rank),
    isActive: link.is_active,
    writeMode: link.write_mode ?? "only_empty",
    severity: link.severity ?? "error",
    params: Object.fromEntries(
      defs.map((def) => [
        def.key,
        paramText(link.params[def.key], def.input === "bool" ? "false" : ""),
      ]),
    ),
    conditions: link.conditions,
  };
}

function toPatchBody(
  link: FieldRule,
  defs: ParamDef[],
  state: CardState,
): PatchFieldRuleBody {
  return {
    rank: Number(state.rank) || 0,
    is_active: state.isActive,
    params: toParams(link, defs, state.params),
    conditions: state.conditions,
    ...(link.action === "fill" && link.source_kind !== "bool"
      ? { write_mode: state.writeMode }
      : {}),
    ...(link.action === "check" ? { severity: state.severity } : {}),
  };
}

/** The library check type of a check link; "" for a fill. */
function checkTypeOf(link: FieldRule, rule: Rule | undefined): string {
  return link.action === "check" ? (rule?.type ?? "") : "";
}

function linkTitle(link: FieldRule, rule: Rule | undefined): string {
  if (link.rule_id) return rule?.name ?? link.rule_id;
  return linkCopy.sourceKinds[link.source_kind ?? "fixed"];
}

type FieldRuleCardProps = {
  link: FieldRule;
  rule: Rule | undefined;
  /** The field the link is on: a date field's range takes dates. */
  field: RuleField;
  isCompatible: boolean;
  isEditable: boolean;
  isPending: boolean;
  onSave: (body: PatchFieldRuleBody) => Promise<void>;
  onRemove: () => Promise<void>;
};

/** One rule on a field: a fill or a check with its order, params and conditions. */
export function FieldRuleCard(props: FieldRuleCardProps) {
  const { link, rule, field, isCompatible, isEditable, isPending } = props;
  const defs = paramDefs(link, rule, field);
  const [state, setState] = useState<CardState>(() => initialState(link, defs));
  const isLocked = !isEditable || isPending;
  const checkType = checkTypeOf(link, rule);
  const problem = checkParamsProblem(checkType, state.params, field.data_type);
  const update = (patch: Partial<CardState>) =>
    setState((previous) => ({ ...previous, ...patch }));

  return (
    <li className="flex flex-col gap-3 rounded-lg border px-3 py-3 text-sm">
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 flex-col gap-1">
          <span className="font-medium">{linkTitle(link, rule)}</span>
          {!isCompatible ? (
            <Badge variant="destructive">{linkCopy.incompatible}</Badge>
          ) : null}
        </div>
        {isEditable ? (
          <Button
            onClick={() => void props.onRemove()}
            size="sm"
            type="button"
            variant="ghost"
          >
            {linkCopy.remove}
          </Button>
        ) : null}
      </div>
      <OrderAndMode
        isLocked={isLocked}
        link={link}
        onChange={update}
        state={state}
      />
      <ParamInputs
        defs={defs}
        isLocked={isLocked}
        linkId={link.id}
        onChange={(params) => update({ params })}
        values={state.params}
      />
      {checkType ? (
        <CheckHelp
          checkType={checkType}
          dataType={field.data_type}
          problem={problem}
          state={state}
        />
      ) : null}
      <div className="flex flex-col gap-2">
        <p className="text-sm font-medium">{linkCopy.conditions}</p>
        <ConditionsEditor
          disabled={isLocked}
          onChange={(conditions) => update({ conditions })}
          readOnly={!isEditable}
          value={state.conditions}
        />
        <p className="text-muted-foreground text-xs">
          {linkCopy.conditionsHint}
        </p>
      </div>
      {isEditable ? (
        <Button
          disabled={isPending || problem !== null}
          onClick={() => void props.onSave(toPatchBody(link, defs, state))}
          size="sm"
          type="button"
        >
          {isPending ? copy.rules.saving : linkCopy.saveLink}
        </Button>
      ) : null}
    </li>
  );
}

const CHECK_HINTS: Partial<Record<string, string>> = {
  required: linkCopy.requiredHint,
  unique: linkCopy.uniqueHint,
};

/**
 * Under a check's params: what is still missing (the check runs on nothing
 * until it is filled), what the check treats specially, and the message the
 * processing grid will show when it fails.
 */
function CheckHelp(props: {
  checkType: string;
  dataType: string;
  problem: string | null;
  state: CardState;
}) {
  const hint = CHECK_HINTS[props.checkType];
  const preview = props.problem
    ? null
    : previewIssue({
        checkType: props.checkType,
        severity: props.state.severity,
        values: props.state.params,
        dataType: props.dataType,
      });
  return (
    <div className="flex flex-col gap-1 text-xs">
      {props.problem ? (
        <p className="text-destructive" role="alert">
          {props.problem}
        </p>
      ) : null}
      {hint ? <p className="text-muted-foreground">{hint}</p> : null}
      {preview ? (
        <p>
          <span className="text-muted-foreground">{linkCopy.preview} </span>
          {issueMessage(preview, linkCopy.previewField)}
        </p>
      ) : null}
    </div>
  );
}

function OrderAndMode(props: {
  link: FieldRule;
  state: CardState;
  isLocked: boolean;
  onChange: (patch: Partial<CardState>) => void;
}) {
  const { link, state, isLocked, onChange } = props;
  const isBool = link.source_kind === "bool";
  return (
    <div className="grid gap-2 sm:grid-cols-3">
      <div className="flex flex-col gap-1">
        <Label htmlFor={`rank-${link.id}`}>{linkCopy.rank}</Label>
        <Input
          disabled={isLocked}
          id={`rank-${link.id}`}
          onChange={(event) => onChange({ rank: event.target.value })}
          type="number"
          value={state.rank}
        />
      </div>
      {link.action === "fill" ? (
        <div className="flex flex-col gap-1">
          <Label htmlFor={`wm-${link.id}`}>{linkCopy.writeMode}</Label>
          <NativeSelect
            disabled={isLocked || isBool}
            id={`wm-${link.id}`}
            onChange={(event) =>
              onChange({
                writeMode: event.target.value as CardState["writeMode"],
              })
            }
            value={isBool ? "overwrite" : state.writeMode}
          >
            <option value="only_empty">{linkCopy.writeModes.only_empty}</option>
            <option value="overwrite">{linkCopy.writeModes.overwrite}</option>
          </NativeSelect>
          {isBool ? (
            <p className="text-muted-foreground text-xs">
              {linkCopy.writeModeBoolLocked}
            </p>
          ) : null}
        </div>
      ) : (
        <div className="flex flex-col gap-1">
          <Label htmlFor={`sev-${link.id}`}>{linkCopy.severity}</Label>
          <NativeSelect
            disabled={isLocked}
            id={`sev-${link.id}`}
            onChange={(event) =>
              onChange({
                severity: event.target.value as CardState["severity"],
              })
            }
            value={state.severity}
          >
            <option value="error">{linkCopy.severityError}</option>
            <option value="warning">{linkCopy.severityWarning}</option>
          </NativeSelect>
        </div>
      )}
      <div className="flex items-end gap-2">
        <Switch
          checked={state.isActive}
          disabled={isLocked}
          id={`active-${link.id}`}
          onCheckedChange={(isActive) => onChange({ isActive })}
        />
        <Label htmlFor={`active-${link.id}`}>{linkCopy.active}</Label>
      </div>
    </div>
  );
}

function ParamInputs(props: {
  defs: ParamDef[];
  values: Record<string, string>;
  linkId: string;
  isLocked: boolean;
  onChange: (values: Record<string, string>) => void;
}) {
  if (props.defs.length === 0) return null;
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      {props.defs.map((def) => {
        const id = `${def.key}-${props.linkId}`;
        const value = props.values[def.key] ?? "";
        const change = (next: string) =>
          props.onChange({ ...props.values, [def.key]: next });
        return (
          <div className="flex flex-col gap-1" key={def.key}>
            <Label htmlFor={id}>{def.label}</Label>
            {def.input === "lines" ? (
              <Textarea
                disabled={props.isLocked}
                id={id}
                onChange={(event) => change(event.target.value)}
                rows={3}
                value={value}
              />
            ) : def.input === "bool" ? (
              <NativeSelect
                disabled={props.isLocked}
                id={id}
                onChange={(event) => change(event.target.value)}
                value={value}
              >
                <option value="false">{linkCopy.boolValues.false}</option>
                <option value="true">{linkCopy.boolValues.true}</option>
              </NativeSelect>
            ) : (
              <Input
                dir={def.isLtr ? "ltr" : undefined}
                disabled={props.isLocked}
                id={id}
                onChange={(event) => change(event.target.value)}
                placeholder={def.placeholder}
                type={def.input}
                value={value}
              />
            )}
          </div>
        );
      })}
    </div>
  );
}
