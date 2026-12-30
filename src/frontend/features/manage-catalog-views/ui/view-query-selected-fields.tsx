"use client";

import { ArrowDownIcon, ArrowUpIcon, XIcon } from "lucide-react";
import { useId, useRef, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";

import { matchesFieldSearch } from "../lib/field-list";
import { focusNeighborRow } from "../lib/keep-focus";
import type { ViewQueryField } from "../model/view-query-fields";
import { ViewQueryFieldName } from "./view-query-field-name";
import { ViewQueryFieldSearch } from "./view-query-field-search";
import { copy } from "@/shared/copy";
import { Button } from "@/shared/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/shared/ui/tooltip";

const formCopy = copy.catalogs.views.form;

type ViewQuerySelectedFieldsProps = {
  fields: readonly ViewQueryField[];
  /** Dragging ignores a disabled fieldset, so it is locked separately. */
  isLocked: boolean;
  onRemove: (key: string) => void;
  onRemoveAll: () => void;
  onMove: (fromIndex: number, toIndex: number) => void;
};

export function ViewQuerySelectedFields({
  fields,
  isLocked,
  onRemove,
  onRemoveAll,
  onMove,
}: ViewQuerySelectedFieldsProps) {
  const titleId = useId();
  const searchRef = useRef<HTMLInputElement>(null);
  const [search, setSearch] = useState("");
  const indexOf = (key: string) => fields.findIndex((item) => item.key === key);
  const visible = fields.filter((field) => matchesFieldSearch(field, search));

  // Reordering can detach the focused button, and reaching an end disables it.
  function moveKeepingFocus(
    control: HTMLButtonElement,
    move: { from: number; to: number; opposite: Element | null },
  ) {
    flushSync(() => onMove(move.from, move.to));
    const target = control.disabled ? move.opposite : control;
    if (target instanceof HTMLElement) {
      target.focus();
    }
  }

  return (
    <div className="flex min-w-0 flex-col gap-2 rounded-lg border p-2">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-medium" id={titleId}>
          {formCopy.selectedFields}
        </p>
        <Button
          disabled={fields.length === 0}
          onClick={() => {
            searchRef.current?.focus();
            onRemoveAll();
          }}
          size="sm"
          type="button"
          variant="outline"
        >
          {formCopy.removeAllFields}
        </Button>
      </div>
      <ViewQueryFieldSearch
        inputRef={searchRef}
        onChange={setSearch}
        panelTitle={formCopy.selectedFields}
        value={search}
      />
      <ul
        aria-labelledby={titleId}
        className="flex max-h-48 flex-col gap-1 overflow-auto"
      >
        {visible.map((field) => {
          const index = indexOf(field.key);
          return (
            <li
              aria-label={`${formCopy.dragField}: ${field.label}`}
              className="flex items-center gap-1 text-sm"
              draggable={!isLocked}
              key={field.key}
              onDragOver={(event) => event.preventDefault()}
              onDragStart={(event) => {
                event.dataTransfer.setData("text/plain", field.key);
              }}
              onDrop={(event) => {
                event.preventDefault();
                if (!isLocked) {
                  onMove(
                    indexOf(event.dataTransfer.getData("text/plain")),
                    index,
                  );
                }
              }}
            >
              <span className="min-w-0 flex-1 truncate">
                <ViewQueryFieldName field={field} />
              </span>
              <FieldActionButton
                fieldLabel={field.label}
                icon={<ArrowUpIcon aria-hidden />}
                isDisabled={index <= 0}
                label={formCopy.moveUp}
                onAction={(control) =>
                  moveKeepingFocus(control, {
                    from: index,
                    to: index - 1,
                    opposite: control.nextElementSibling,
                  })
                }
              />
              <FieldActionButton
                fieldLabel={field.label}
                icon={<ArrowDownIcon aria-hidden />}
                isDisabled={index === fields.length - 1}
                label={formCopy.moveDown}
                onAction={(control) =>
                  moveKeepingFocus(control, {
                    from: index,
                    to: index + 1,
                    opposite: control.previousElementSibling,
                  })
                }
              />
              <FieldActionButton
                fieldLabel={field.label}
                icon={<XIcon aria-hidden />}
                label={formCopy.removeField}
                onAction={(control) => {
                  focusNeighborRow(control, searchRef.current);
                  onRemove(field.key);
                }}
              />
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function FieldActionButton({
  label,
  fieldLabel,
  icon,
  isDisabled = false,
  onAction,
}: {
  label: string;
  fieldLabel: string;
  icon: ReactNode;
  isDisabled?: boolean;
  onAction: (control: HTMLButtonElement) => void;
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          aria-label={`${label}: ${fieldLabel}`}
          disabled={isDisabled}
          onClick={(event) => onAction(event.currentTarget)}
          size="icon-sm"
          type="button"
          variant="ghost"
        >
          {icon}
        </Button>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}
