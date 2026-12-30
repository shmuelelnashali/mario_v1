"use client";

import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { AttachRuleDialog, type AttachBody } from "./attach-rule-dialog";
import { FieldRuleCard } from "./field-rule-card";
import {
  compatibleRules,
  invalidateStandardOnStale,
  isFieldRuleCompatible,
  rulesErrorMessage,
  useCreateFieldRule,
  useDeleteFieldRule,
  useFieldRules,
  usePatchFieldRule,
  useRules,
  type FieldRule,
  type PatchFieldRuleBody,
  type Rule,
  type TableField,
} from "@/entities/standard";
import { copy } from "@/shared/copy";
import { Button } from "@/shared/ui/button";

const linkCopy = copy.rules.link;
const systemCopy = copy.rules.systemChecks;

type FieldRulesTabProps = {
  catalogId: string;
  field: TableField;
  isEditable: boolean;
};

export function FieldRulesTab({
  catalogId,
  field,
  isEditable,
}: FieldRulesTabProps) {
  const queryClient = useQueryClient();
  const rules = useRules();
  const links = useFieldRules(catalogId);
  const create = useCreateFieldRule({ catalogId });
  const patch = usePatchFieldRule({ catalogId });
  const remove = useDeleteFieldRule({ catalogId });
  const [attachAction, setAttachAction] = useState<Rule["action"] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const ruleById = new Map((rules.data ?? []).map((rule) => [rule.id, rule]));
  const fieldLinks = (links.data ?? []).filter(
    (link) => link.table_field_id === field.id,
  );

  async function withError(run: () => Promise<unknown>) {
    setError(null);
    try {
      await run();
    } catch (err) {
      invalidateStandardOnStale(queryClient, err, catalogId);
      setError(rulesErrorMessage(err));
    }
  }

  if (field.is_id) {
    return (
      <p className="text-muted-foreground text-sm">
        {linkCopy.identityDisabled}
      </p>
    );
  }

  const attachOptions = attachAction
    ? compatibleRules(rules.data ?? [], attachAction, field.data_type).map(
        (rule) => ({ id: rule.id, name: rule.name }),
      )
    : [];

  return (
    <div className="flex flex-col gap-4">
      <SystemChecks field={field} />
      {(["check", "fill"] as const).map((action) => (
        <RuleSection
          action={action}
          field={field}
          isEditable={isEditable}
          isPending={patch.isPending}
          key={action}
          links={fieldLinks.filter((link) => link.action === action)}
          onAttach={() => setAttachAction(action)}
          onRemove={(link) =>
            withError(() => remove.mutateAsync({ id: link.id }))
          }
          onSave={(link, body) =>
            withError(() =>
              patch.mutateAsync({
                id: link.id,
                rowVersion: link.row_version,
                body,
              }),
            )
          }
          ruleById={ruleById}
        />
      ))}
      {error ? (
        <p className="text-destructive text-sm" role="alert">
          {error}
        </p>
      ) : null}
      <Button asChild size="sm" variant="link">
        <Link href="/admin/rules">{linkCopy.createNew}</Link>
      </Button>
      <AttachRuleDialog
        action={attachAction}
        // A fresh draft for every opening, including after a successful add.
        key={attachAction ?? "closed"}
        onOpenChange={(isDialogOpen) => {
          if (!isDialogOpen) setAttachAction(null);
        }}
        onSelect={(body: AttachBody) =>
          void withError(async () => {
            if (!attachAction) return;
            await create.mutateAsync({
              ...body,
              table_field_id: field.id,
              action: attachAction,
            });
            setAttachAction(null);
          })
        }
        options={attachOptions}
      />
    </div>
  );
}

function RuleSection(props: {
  action: Rule["action"];
  field: TableField;
  links: FieldRule[];
  ruleById: Map<string, Rule>;
  isEditable: boolean;
  isPending: boolean;
  onAttach: () => void;
  onSave: (link: FieldRule, body: PatchFieldRuleBody) => Promise<void>;
  onRemove: (link: FieldRule) => Promise<void>;
}) {
  return (
    <section className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-medium">{linkCopy[props.action]}</h3>
        {props.isEditable ? (
          <Button
            aria-label={`${linkCopy.attach}: ${linkCopy[props.action]}`}
            onClick={props.onAttach}
            size="sm"
            type="button"
            variant="outline"
          >
            {linkCopy.attach}
          </Button>
        ) : null}
      </div>
      {props.links.length === 0 ? (
        <p className="text-muted-foreground text-sm">{linkCopy.empty}</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {props.links.map((link) => {
            const rule = link.rule_id
              ? props.ruleById.get(link.rule_id)
              : undefined;
            return (
              <FieldRuleCard
                field={props.field}
                isCompatible={isFieldRuleCompatible(
                  link,
                  rule,
                  props.field.data_type,
                )}
                isEditable={props.isEditable}
                isPending={props.isPending}
                key={`${link.id}-${link.row_version}`}
                link={link}
                onRemove={() => props.onRemove(link)}
                onSave={(body) => props.onSave(link, body)}
                rule={rule}
              />
            );
          })}
        </ul>
      )}
    </section>
  );
}

function SystemChecks({ field }: { field: TableField }) {
  return (
    <section className="flex flex-col gap-2">
      <h3 className="text-sm font-medium">{systemCopy.title}</h3>
      <ul className="flex flex-col gap-1">
        <li className="text-muted-foreground rounded-lg border px-3 py-2 text-sm">
          {systemCopy.typing}
        </li>
        {field.fill_mode === "options" ? (
          <li className="text-muted-foreground rounded-lg border px-3 py-2 text-sm">
            {systemCopy.hierarchy}
          </li>
        ) : null}
        {field.data_type === "wkt" ? (
          <li className="text-muted-foreground rounded-lg border px-3 py-2 text-sm">
            {systemCopy.geometry}
          </li>
        ) : null}
      </ul>
    </section>
  );
}
