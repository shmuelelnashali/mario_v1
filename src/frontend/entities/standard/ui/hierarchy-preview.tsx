"use client";

import { useState } from "react";

import { previewOptions } from "../lib/hierarchy";
import type { TableField } from "../api/table-fields-api";
import { useFieldNodes, useFieldValues } from "../api/use-standard-queries";
import { copy } from "@/shared/copy";
import { Label } from "@/shared/ui/label";
import { NativeSelect } from "@/shared/ui/native-select";

type Selection = Readonly<Record<string, string>>;

type HierarchyPreviewProps = {
  catalogId: string;
  /** The parent chain from the root field down to the previewed field. */
  chain: readonly TableField[];
  labelFor: (field: TableField) => string;
};

type LevelProps = {
  catalogId: string;
  field: TableField;
  parentField: TableField | undefined;
  label: string;
  parentValueId: string | null;
  value: string;
  onChange: (valueId: string) => void;
};

function PreviewLevel(props: LevelProps) {
  const { catalogId, field, parentField, parentValueId } = props;
  const values = useFieldValues({ catalogId, fieldId: field.id });
  const nodes = useFieldNodes({ catalogId, fieldId: field.id });
  const parentNodes = useFieldNodes({
    catalogId,
    fieldId: parentField?.id,
  });
  const options = previewOptions({
    nodes: nodes.data ?? [],
    values: values.data ?? [],
    parentNodes: parentNodes.data ?? [],
    parentValueId,
  });
  const id = `hierarchy-preview-${field.id}`;
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>{props.label}</Label>
      <NativeSelect
        id={id}
        onChange={(event) => props.onChange(event.target.value)}
        value={props.value}
      >
        <option value="">{copy.standard.editor.preview.none}</option>
        {options.map((option) => (
          <option key={option.id} value={option.id}>
            {option.label_he}
          </option>
        ))}
      </NativeSelect>
    </div>
  );
}

/**
 * Read-only trial of the chain: choosing a parent narrows its child, changing a parent
 * clears everything below. Built only from the server's nodes — nothing is saved.
 */
export function HierarchyPreview({
  catalogId,
  chain,
  labelFor,
}: HierarchyPreviewProps) {
  const [selection, setSelection] = useState<Selection>({});

  function choose(levelIndex: number, valueId: string) {
    const next: Record<string, string> = {};
    chain.forEach((field, index) => {
      const kept = selection[field.id];
      if (index < levelIndex && kept) next[field.id] = kept;
      if (index === levelIndex && valueId) next[field.id] = valueId;
    });
    setSelection(next);
  }

  return (
    <section
      aria-label={copy.standard.editor.preview.title}
      className="flex flex-col gap-3 rounded-lg border p-3"
    >
      <h4 className="text-sm font-medium">
        {copy.standard.editor.preview.title}
      </h4>
      <p className="text-muted-foreground text-xs">
        {copy.standard.editor.preview.description}
      </p>
      {chain.map((field, index) => {
        const parentField = index === 0 ? undefined : chain[index - 1];
        return (
          <PreviewLevel
            field={field}
            catalogId={catalogId}
            key={field.id}
            label={labelFor(field)}
            onChange={(valueId) => choose(index, valueId)}
            parentField={parentField}
            parentValueId={
              parentField ? (selection[parentField.id] ?? null) : null
            }
            value={selection[field.id] ?? ""}
          />
        );
      })}
    </section>
  );
}
