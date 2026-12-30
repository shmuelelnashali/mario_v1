"use client";

import { XIcon } from "lucide-react";
import { useState } from "react";

import { FieldDetailsTab } from "./field-details-tab";
import { FieldRulesTab } from "./field-rules-tab";
import { FieldTypeTab } from "./field-type-tab";
import { NodesEditor } from "./nodes-editor";
import { ValuesEditor } from "./values-editor";
import {
  FieldStatusBadge,
  HierarchyPreview,
  fieldChain,
  type FieldDefinition,
  type TableField,
  type TableFieldRow,
} from "@/entities/standard";
import { copy } from "@/shared/copy";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/shared/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/shared/ui/tabs";

const cardCopy = copy.standard.editor.card;

type TableFieldCardProps = {
  catalogId: string;
  row: TableFieldRow;
  fields: readonly TableField[];
  definitions: readonly FieldDefinition[];
  /** Draft + permission; everything below is read-only otherwise. */
  isEditable: boolean;
  /** From `?tab=` (publish-check deep links open Rules). */
  initialTab?: string | null;
  onClose: () => void;
  onSelectField: (fieldId: string) => void;
};

function labelOf(
  field: TableField,
  definitions: readonly FieldDefinition[],
): string {
  return (
    definitions.find((item) => item.id === field.field_definition_id)
      ?.label_he ?? field.physical_name
  );
}

function ValuesTab(props: {
  catalogId: string;
  field: TableField;
  fields: readonly TableField[];
  definitions: readonly FieldDefinition[];
  isEditable: boolean;
}) {
  const { catalogId, field, fields, definitions, isEditable } = props;
  if (field.fill_mode !== "options") {
    return (
      <p className="text-muted-foreground text-sm">
        {cardCopy.valuesNeedOptions}
      </p>
    );
  }
  const parentField = fields.find((item) => item.id === field.parent_field_id);
  const chain = fieldChain(fields, field.id);
  return (
    <div className="flex flex-col gap-6">
      <ValuesEditor
        fieldId={field.id}
        catalogId={catalogId}
        isEditable={isEditable}
      />
      <NodesEditor
        field={field}
        catalogId={catalogId}
        isEditable={isEditable}
        parentField={parentField}
      />
      <HierarchyPreview
        chain={chain}
        catalogId={catalogId}
        labelFor={(item) => labelOf(item, definitions)}
      />
    </div>
  );
}

type FieldCardTab = "details" | "type" | "values" | "rules";

function fieldCardTab(value: string | null | undefined): FieldCardTab {
  if (value === "type" || value === "values" || value === "rules") {
    return value;
  }
  return "details";
}

/** The opened field's card: details, type, values & hierarchy, rules (J4). */
export function TableFieldCard({
  catalogId,
  row,
  fields,
  definitions,
  isEditable,
  initialTab,
  onClose,
  onSelectField,
}: TableFieldCardProps) {
  const { field, definition } = row;
  const [notice, setNotice] = useState<string | null>(null);
  const title = definition?.label_he ?? copy.standard.fields.unknownField;
  return (
    <section aria-label={title}>
      <Card>
        <CardHeader className="flex flex-row items-start justify-between gap-3">
          <div className="flex min-w-0 flex-col gap-1">
            <CardTitle className="text-base">{title}</CardTitle>
            <code
              className="text-muted-foreground w-fit font-mono text-xs"
              dir="ltr"
            >
              {definition?.key ?? field.physical_name}
            </code>
            <div className="flex flex-wrap gap-1">
              {field.is_id ? (
                <Badge variant="outline">
                  {copy.standard.fields.identityBadge}
                </Badge>
              ) : null}
              {definition ? (
                <FieldStatusBadge status={definition.status} />
              ) : null}
            </div>
          </div>
          <Button
            onClick={onClose}
            size="icon-sm"
            type="button"
            variant="ghost"
          >
            <XIcon aria-hidden />
            <span className="sr-only">{cardCopy.close}</span>
          </Button>
        </CardHeader>
        <CardContent>
          {notice ? (
            <p className="text-destructive mb-3 text-sm" role="alert">
              {notice}
            </p>
          ) : null}
          <Tabs defaultValue={fieldCardTab(initialTab)}>
            <TabsList variant="line">
              <TabsTrigger value="details">{cardCopy.tabs.details}</TabsTrigger>
              <TabsTrigger value="type">{cardCopy.tabs.type}</TabsTrigger>
              <TabsTrigger value="values">{cardCopy.tabs.values}</TabsTrigger>
              <TabsTrigger value="rules">{cardCopy.tabs.rules}</TabsTrigger>
            </TabsList>
            <TabsContent className="pt-4" value="details">
              <FieldDetailsTab
                definition={definition}
                key={`${field.id}-${field.row_version}`}
                definitions={definitions}
                field={field}
                fields={fields}
                catalogId={catalogId}
                isEditable={isEditable}
                onNotice={setNotice}
                onRemoved={onClose}
                onSelectField={onSelectField}
              />
            </TabsContent>
            <TabsContent className="pt-4" value="type">
              <FieldTypeTab
                field={field}
                onNotice={setNotice}
                key={`${field.id}-${field.row_version}`}
                catalogId={catalogId}
                isEditable={isEditable}
              />
            </TabsContent>
            <TabsContent className="pt-4" value="values">
              <ValuesTab
                definitions={definitions}
                field={field}
                fields={fields}
                catalogId={catalogId}
                isEditable={isEditable}
              />
            </TabsContent>
            <TabsContent className="pt-4" value="rules">
              <FieldRulesTab
                field={field}
                catalogId={catalogId}
                isEditable={isEditable}
              />
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>
    </section>
  );
}
