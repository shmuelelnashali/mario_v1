"use client";

import { PlusIcon, Trash2Icon } from "lucide-react";

import {
  CONDITION_OPS,
  MAX_CONDITIONS,
  conditionValueProblem,
  createEmptyCondition,
  isOrderOp,
  isValueLessOp,
  joinBetween,
  splitBetween,
  type ConditionAtom,
  type ConditionOp,
  type ConditionsV1,
} from "@/shared/lib/conditions";
import { copy } from "@/shared/copy";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { NativeSelect } from "@/shared/ui/native-select";

export type ConditionOnOption = { value: string; label: string };

type ConditionsEditorProps = {
  value: ConditionsV1;
  onChange: (next: ConditionsV1) => void;
  /** When set, `on` is chosen from this list; otherwise a free-text field_key input. */
  onOptions?: ConditionOnOption[];
  disabled?: boolean;
  readOnly?: boolean;
};

function updateAt(
  conditions: ConditionsV1,
  index: number,
  patch: Partial<ConditionAtom>,
): ConditionsV1 {
  return conditions.map((atom, i) =>
    i === index ? { ...atom, ...patch } : atom,
  );
}

export function ConditionsEditor({
  value,
  onChange,
  onOptions,
  disabled = false,
  readOnly = false,
}: ConditionsEditorProps) {
  const isLocked = disabled || readOnly;
  const canAdd = !isLocked && value.length < MAX_CONDITIONS;

  function addRow() {
    if (!canAdd) {
      return;
    }
    const next = createEmptyCondition();
    if (onOptions?.[0]) {
      next.on = onOptions[0].value;
    }
    onChange([...value, next]);
  }

  function removeRow(index: number) {
    if (isLocked) {
      return;
    }
    onChange(value.filter((_, i) => i !== index));
  }

  return (
    <div className="flex flex-col gap-3">
      {value.length === 0 ? (
        <p className="text-muted-foreground text-sm">{copy.conditions.empty}</p>
      ) : null}
      <ul className="flex flex-col gap-3">
        {value.map((atom, index) => {
          const shouldShowValue = !isValueLessOp(atom.op);
          return (
            <li
              className="bg-muted/40 flex flex-col gap-2 rounded-lg border p-3"
              // ConditionsV1 atoms have no stable id; index is the edit identity.
              // eslint-disable-next-line react/no-array-index-key -- intentional
              key={index}
            >
              <div className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor={`condition-on-${index}`}>
                    {copy.conditions.on}
                  </Label>
                  {onOptions && onOptions.length > 0 ? (
                    <NativeSelect
                      disabled={isLocked}
                      id={`condition-on-${index}`}
                      onChange={(event) =>
                        onChange(
                          updateAt(value, index, { on: event.target.value }),
                        )
                      }
                      value={atom.on}
                    >
                      {onOptions.map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </NativeSelect>
                  ) : (
                    <Input
                      disabled={isLocked}
                      dir="ltr"
                      id={`condition-on-${index}`}
                      onChange={(event) =>
                        onChange(
                          updateAt(value, index, { on: event.target.value }),
                        )
                      }
                      placeholder={copy.conditions.onPlaceholder}
                      value={atom.on}
                    />
                  )}
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor={`condition-op-${index}`}>
                    {copy.conditions.op}
                  </Label>
                  <NativeSelect
                    disabled={isLocked}
                    id={`condition-op-${index}`}
                    onChange={(event) => {
                      const op = event.target.value as ConditionOp;
                      const patch: Partial<ConditionAtom> = { op };
                      if (isValueLessOp(op)) {
                        patch.value = undefined;
                      }
                      onChange(updateAt(value, index, patch));
                    }}
                    value={atom.op}
                  >
                    {CONDITION_OPS.map((op) => (
                      <option key={op} value={op}>
                        {copy.conditions.ops[op]}
                      </option>
                    ))}
                  </NativeSelect>
                </div>
                {!readOnly ? (
                  <div className="flex items-end">
                    <Button
                      aria-label={copy.conditions.remove}
                      disabled={isLocked}
                      onClick={() => removeRow(index)}
                      size="icon"
                      type="button"
                      variant="ghost"
                    >
                      <Trash2Icon />
                    </Button>
                  </div>
                ) : null}
              </div>
              {shouldShowValue ? (
                <ConditionValue
                  atom={atom}
                  index={index}
                  isLocked={isLocked}
                  onValue={(next) =>
                    onChange(updateAt(value, index, { value: next }))
                  }
                />
              ) : null}
            </li>
          );
        })}
      </ul>
      {!readOnly ? (
        <div className="flex items-center gap-2">
          <Button
            disabled={!canAdd}
            onClick={addRow}
            size="sm"
            type="button"
            variant="outline"
          >
            <PlusIcon />
            {copy.conditions.add}
          </Button>
          {value.length >= MAX_CONDITIONS ? (
            <span className="text-muted-foreground text-xs">
              {copy.conditions.maxReached}
            </span>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

/**
 * The value of one condition: one field, or two (from, to) for between. An
 * order op says what it compares, and what the server would refuse.
 */
function ConditionValue(props: {
  atom: ConditionAtom;
  index: number;
  isLocked: boolean;
  onValue: (value: string) => void;
}) {
  const { atom, index, isLocked, onValue } = props;
  const problem = conditionValueProblem(atom);
  const problemId = `condition-problem-${index}`;
  const field = (input: {
    id: string;
    label: string;
    value: string;
    onValue: (value: string) => void;
  }) => (
    <div className="flex flex-1 flex-col gap-1.5">
      <Label htmlFor={input.id}>{input.label}</Label>
      <Input
        aria-describedby={problem ? problemId : undefined}
        aria-invalid={problem ? true : undefined}
        disabled={isLocked}
        dir="ltr"
        id={input.id}
        onChange={(event) => input.onValue(event.target.value)}
        value={input.value}
      />
    </div>
  );
  const [min, max] = splitBetween(atom.value);
  return (
    <div className="flex flex-col gap-1.5">
      {atom.op === "between" ? (
        <div className="flex gap-2">
          {field({
            id: `condition-min-${index}`,
            label: copy.conditions.min,
            value: min,
            onValue: (next) => onValue(joinBetween(next, max)),
          })}
          {field({
            id: `condition-max-${index}`,
            label: copy.conditions.max,
            value: max,
            onValue: (next) => onValue(joinBetween(min, next)),
          })}
        </div>
      ) : (
        field({
          id: `condition-value-${index}`,
          label: copy.conditions.value,
          value: atom.value ?? "",
          onValue,
        })
      )}
      {problem ? (
        <p className="text-destructive text-xs" id={problemId} role="alert">
          {copy.conditions.valueProblems[problem]}
        </p>
      ) : null}
      {isOrderOp(atom.op) ? (
        <p className="text-muted-foreground text-xs">
          {copy.conditions.orderHint}
        </p>
      ) : null}
    </div>
  );
}
