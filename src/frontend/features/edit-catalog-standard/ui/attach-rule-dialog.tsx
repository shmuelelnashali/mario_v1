"use client";

import { useState } from "react";

import type { CreateFieldRuleBody } from "@/entities/standard";
import { copy } from "@/shared/copy";
import type { ConditionsV1 } from "@/shared/lib/conditions";
import { cn } from "@/shared/lib/utils";
import { Button } from "@/shared/ui/button";
import { ConditionsEditor } from "@/shared/ui/conditions-editor";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/shared/ui/dialog";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { NativeSelect } from "@/shared/ui/native-select";

const linkCopy = copy.rules.link;

type InlineSource = "fixed" | "list_value" | "field" | "raw_field" | "bool";
type Mode = "library" | "inline";

/** What the dialog hands back: the rule part of a new field rule. */
export type AttachBody = Pick<
  CreateFieldRuleBody,
  "rule_id" | "source_kind" | "params" | "conditions"
>;

type AttachOption = { id: string; name: string };

type AttachRuleDialogProps = {
  action: "fill" | "check" | null;
  options: AttachOption[];
  onSelect: (body: AttachBody) => void;
  onOpenChange: (open: boolean) => void;
};

const INLINE_PARAM_KEY: Record<InlineSource, string> = {
  fixed: "value",
  list_value: "code",
  field: "field_key",
  raw_field: "column",
  bool: "otherwise",
};

type DraftState = {
  mode: Mode;
  search: string;
  selectedId: string | null;
  inlineSource: InlineSource;
  paramValue: string;
  sourceField: string;
  conditions: ConditionsV1;
};

const EMPTY_DRAFT: DraftState = {
  mode: "library",
  search: "",
  selectedId: null,
  inlineSource: "fixed",
  paramValue: "",
  sourceField: "",
  conditions: [],
};

/** The body for the chosen mode, or the message that says what is missing. */
function buildBody(
  action: "fill" | "check",
  draft: DraftState,
): AttachBody | string {
  if (action === "check" || draft.mode === "library") {
    if (!draft.selectedId) return linkCopy.pickRuleFirst;
    return {
      rule_id: draft.selectedId,
      ...(action === "fill"
        ? {
            source_kind: "rule" as const,
            params: draft.sourceField
              ? { source_field: draft.sourceField }
              : {},
          }
        : {}),
      conditions: draft.conditions,
    };
  }
  const isBool = draft.inlineSource === "bool";
  if (!isBool && draft.paramValue.trim() === "") return linkCopy.paramRequired;
  return {
    source_kind: draft.inlineSource,
    params: {
      [INLINE_PARAM_KEY[draft.inlineSource]]: isBool
        ? draft.paramValue || "false"
        : draft.paramValue,
    },
    conditions: draft.conditions,
  };
}

/** Adds a check or a fill to a field: a library rule, or (fills) a source defined here. */
export function AttachRuleDialog({
  action,
  options,
  onSelect,
  onOpenChange,
}: AttachRuleDialogProps) {
  const [draft, setDraft] = useState<DraftState>(EMPTY_DRAFT);
  const [error, setError] = useState<string | null>(null);
  const update = (patch: Partial<DraftState>) => {
    setError(null);
    setDraft((previous) => ({ ...previous, ...patch }));
  };

  function confirm() {
    if (!action) return;
    const body = buildBody(action, draft);
    if (typeof body === "string") {
      setError(body);
      return;
    }
    onSelect(body);
  }

  const isLibraryMode = action === "check" || draft.mode === "library";

  return (
    <Dialog
      onOpenChange={(open) => {
        if (!open) {
          setDraft(EMPTY_DRAFT);
          setError(null);
        }
        onOpenChange(open);
      }}
      open={action !== null}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{linkCopy.attachTitle}</DialogTitle>
        </DialogHeader>
        {action === "fill" ? (
          <div className="flex flex-col gap-1">
            <Label htmlFor="attach-mode">{linkCopy.mode}</Label>
            <NativeSelect
              id="attach-mode"
              onChange={(event) => update({ mode: event.target.value as Mode })}
              value={draft.mode}
            >
              <option value="library">{linkCopy.modeLibrary}</option>
              <option value="inline">{linkCopy.modeInline}</option>
            </NativeSelect>
          </div>
        ) : null}
        {isLibraryMode ? (
          <LibraryPicker
            action={action}
            draft={draft}
            onChange={update}
            options={options}
          />
        ) : (
          <InlineFields draft={draft} onChange={update} />
        )}
        <div className="flex flex-col gap-2">
          <p className="text-sm font-medium">{linkCopy.conditions}</p>
          <ConditionsEditor
            onChange={(conditions) => update({ conditions })}
            value={draft.conditions}
          />
          <p className="text-muted-foreground text-xs">
            {linkCopy.conditionsHint}
          </p>
        </div>
        {error ? (
          <p className="text-destructive text-sm" role="alert">
            {error}
          </p>
        ) : null}
        <DialogFooter>
          <Button onClick={confirm} type="button">
            {linkCopy.confirmAttach}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function LibraryPicker(props: {
  action: "fill" | "check" | null;
  options: AttachOption[];
  draft: DraftState;
  onChange: (patch: Partial<DraftState>) => void;
}) {
  const { draft, options, onChange } = props;
  const filtered = options.filter((item) =>
    item.name.toLowerCase().includes(draft.search.trim().toLowerCase()),
  );
  return (
    <>
      <Input
        aria-label={linkCopy.search}
        onChange={(event) => onChange({ search: event.target.value })}
        placeholder={linkCopy.search}
        type="search"
        value={draft.search}
      />
      {filtered.length === 0 ? (
        <p className="text-muted-foreground text-sm">{linkCopy.noCompatible}</p>
      ) : (
        <ul
          aria-label={linkCopy.pickLabel}
          className="flex max-h-60 flex-col gap-1 overflow-y-auto"
          role="listbox"
        >
          {filtered.map((item) => (
            <li key={item.id} role="none">
              <button
                aria-selected={draft.selectedId === item.id}
                className={cn(
                  "hover:bg-muted w-full rounded-lg border px-3 py-2 text-start text-sm",
                  draft.selectedId === item.id && "border-primary",
                )}
                onClick={() => onChange({ selectedId: item.id })}
                role="option"
                type="button"
              >
                {item.name}
              </button>
            </li>
          ))}
        </ul>
      )}
      {props.action === "fill" ? (
        <div className="flex flex-col gap-1">
          <Label htmlFor="attach-source-field">
            {linkCopy.sourceParams.source_field}
          </Label>
          <Input
            dir="ltr"
            id="attach-source-field"
            onChange={(event) => onChange({ sourceField: event.target.value })}
            value={draft.sourceField}
          />
        </div>
      ) : null}
    </>
  );
}

function InlineFields(props: {
  draft: DraftState;
  onChange: (patch: Partial<DraftState>) => void;
}) {
  const { draft, onChange } = props;
  const paramKey = INLINE_PARAM_KEY[draft.inlineSource];
  return (
    <>
      <div className="flex flex-col gap-1">
        <Label htmlFor="attach-source-kind">{linkCopy.sourceKind}</Label>
        <NativeSelect
          id="attach-source-kind"
          onChange={(event) =>
            onChange({
              inlineSource: event.target.value as InlineSource,
              paramValue: "",
            })
          }
          value={draft.inlineSource}
        >
          {(Object.keys(INLINE_PARAM_KEY) as InlineSource[]).map((source) => (
            <option key={source} value={source}>
              {linkCopy.sourceKinds[source]}
            </option>
          ))}
        </NativeSelect>
      </div>
      <div className="flex flex-col gap-1">
        <Label htmlFor="attach-param">
          {
            linkCopy.sourceParams[
              paramKey as keyof typeof linkCopy.sourceParams
            ]
          }
        </Label>
        {draft.inlineSource === "bool" ? (
          <NativeSelect
            id="attach-param"
            onChange={(event) => onChange({ paramValue: event.target.value })}
            value={draft.paramValue || "false"}
          >
            <option value="false">{linkCopy.boolValues.false}</option>
            <option value="true">{linkCopy.boolValues.true}</option>
          </NativeSelect>
        ) : (
          <Input
            id="attach-param"
            onChange={(event) => onChange({ paramValue: event.target.value })}
            value={draft.paramValue}
          />
        )}
      </div>
    </>
  );
}
