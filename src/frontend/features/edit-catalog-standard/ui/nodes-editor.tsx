"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import {
  groupNodesByParent,
  invalidateStandardOnStale,
  isFloatingNode,
  standardErrorMessage,
  useCreateFieldNode,
  useDeleteFieldNode,
  useFieldNodes,
  useFieldValues,
  type ParentGroup,
  type TableField,
  type TableFieldValue,
} from "@/entities/standard";
import { copy } from "@/shared/copy";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import { NativeSelect } from "@/shared/ui/native-select";

const treeCopy = copy.standard.editor.tree;

type Scope = { catalogId: string; fieldId: string };

type GroupSectionProps = {
  scope: Scope;
  field: TableField;
  group: ParentGroup;
  values: readonly TableFieldValue[];
  isEditable: boolean;
};

function groupTitle(group: ParentGroup, field: TableField): string {
  if (group.parentNode) {
    return `${treeCopy.underParent} ${group.parentValue?.label_he ?? ""}`;
  }
  return field.parent_field_id ? treeCopy.floatingGroup : treeCopy.rootGroup;
}

function GroupSection({
  scope,
  field,
  group,
  values,
  isEditable,
}: GroupSectionProps) {
  const queryClient = useQueryClient();
  const create = useCreateFieldNode(scope);
  const remove = useDeleteFieldNode(scope);
  const [chosen, setChosen] = useState("");
  const [error, setError] = useState<string | null>(null);
  const taken = new Set(group.children.map((child) => child.node.value_id));
  const available = values.filter((value) => !taken.has(value.id));

  async function add() {
    if (chosen === "") return;
    const valueId = chosen;
    setError(null);
    // Clear right away: the refetch after the write must not wipe a newer choice.
    setChosen("");
    try {
      await create.mutateAsync({
        value_id: valueId,
        parent_node_id: group.parentNode?.id ?? null,
        sort_order: group.children.length,
      });
    } catch (failure) {
      setChosen(valueId);
      setError(standardErrorMessage(failure));
      invalidateStandardOnStale(queryClient, failure, scope.catalogId);
    }
  }

  async function removeNode(nodeId: string, rowVersion: number) {
    setError(null);
    try {
      await remove.mutateAsync({ nodeId, rowVersion });
    } catch (failure) {
      setError(standardErrorMessage(failure));
      invalidateStandardOnStale(queryClient, failure, scope.catalogId);
    }
  }

  const selectId = `node-add-${scope.fieldId}-${group.parentNode?.id ?? "root"}`;
  return (
    <section className="flex flex-col gap-2 rounded-lg border p-3">
      <h5 className="text-sm font-medium">{groupTitle(group, field)}</h5>
      {!group.parentNode && field.parent_field_id ? (
        <p className="text-muted-foreground text-xs">{treeCopy.floatingHint}</p>
      ) : null}
      {group.children.length === 0 ? (
        <p className="text-muted-foreground text-sm">{treeCopy.emptyGroup}</p>
      ) : (
        <ul className="flex flex-col gap-1">
          {group.children.map(({ node, value }) => (
            <li
              className="flex items-center justify-between gap-2 text-sm"
              key={node.id}
            >
              <span className="flex items-center gap-2">
                {value?.label_he ?? node.value_id}
                {isFloatingNode(node, field) ? (
                  <Badge variant="outline">{treeCopy.floating}</Badge>
                ) : null}
              </span>
              {isEditable ? (
                <Button
                  onClick={() => void removeNode(node.id, node.row_version)}
                  size="sm"
                  type="button"
                  variant="ghost"
                >
                  {treeCopy.removeNode}
                  <span className="sr-only"> {value?.label_he}</span>
                </Button>
              ) : null}
            </li>
          ))}
        </ul>
      )}
      {isEditable ? (
        <div className="flex items-center gap-2">
          <NativeSelect
            aria-label={`${treeCopy.pickValue} — ${groupTitle(group, field)}`}
            disabled={available.length === 0}
            id={selectId}
            onChange={(event) => setChosen(event.target.value)}
            value={chosen}
          >
            <option value="">
              {available.length === 0 ? treeCopy.noneToAdd : treeCopy.pickValue}
            </option>
            {available.map((value) => (
              <option key={value.id} value={value.id}>
                {value.label_he}
              </option>
            ))}
          </NativeSelect>
          <Button
            disabled={chosen === "" || create.isPending}
            onClick={() => void add()}
            size="sm"
            type="button"
          >
            {treeCopy.addNode}
          </Button>
        </div>
      ) : null}
      {error ? (
        <p className="text-destructive text-xs" role="alert">
          {error}
        </p>
      ) : null}
    </section>
  );
}

function NoNodesHeader({ hasNoNodes }: { hasNoNodes: boolean }) {
  return (
    <>
      <div className="flex items-center gap-2">
        <h4 className="text-sm font-medium">{treeCopy.title}</h4>
        {hasNoNodes ? (
          <Badge variant="destructive">{treeCopy.noValues}</Badge>
        ) : null}
      </div>
    </>
  );
}

type NodesEditorProps = {
  catalogId: string;
  field: TableField;
  /** The field's parent (when it has one): its nodes are this field's parents. */
  parentField: TableField | undefined;
  isEditable: boolean;
};

/**
 * Hierarchy editor for one options field: its values grouped under each parent node
 * (any depth: every level is edited on its own field). The same value may sit under
 * several parents; values without a parent are floating.
 */
export function NodesEditor({
  catalogId,
  field,
  parentField,
  isEditable,
}: NodesEditorProps) {
  const scope = { catalogId, fieldId: field.id };
  const values = useFieldValues(scope);
  const nodes = useFieldNodes(scope);
  const parentScope = { catalogId, fieldId: parentField?.id };
  const parentValues = useFieldValues(parentScope);
  const parentNodes = useFieldNodes(parentScope);

  const groups = groupNodesByParent({
    nodes: nodes.data ?? [],
    values: values.data ?? [],
    parentNodes: parentNodes.data ?? [],
    parentValues: parentValues.data ?? [],
  });
  const hasNoNodes = (nodes.data ?? []).length === 0;

  return (
    <section aria-label={treeCopy.title} className="flex flex-col gap-3">
      <NoNodesHeader hasNoNodes={hasNoNodes && !nodes.isPending} />
      {groups.map((group) => (
        <GroupSection
          field={field}
          group={group}
          isEditable={isEditable}
          key={group.parentNode?.id ?? "orphans"}
          scope={scope}
          values={values.data ?? []}
        />
      ))}
    </section>
  );
}
