"use client";

import { useState } from "react";

import {
  StandardApiError,
  rulesErrorMessage,
  useRules,
  type Rule,
} from "@/entities/standard";
import {
  canAttemptEditGlobalRule,
  canCreateGlobalRule,
  useMe,
} from "@/entities/session";
import { RuleCardActions, RuleForm } from "@/features/manage-rules";
import { copy } from "@/shared/copy";
import { Button } from "@/shared/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/shared/ui/card";
import { DataTable, type DataTableColumn } from "@/shared/ui/data-table";
import { EmptyState } from "@/shared/ui/empty-state";
import { ErrorState } from "@/shared/ui/error-state";
import { Skeleton } from "@/shared/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/shared/ui/tabs";

const rulesCopy = copy.rules;

type Mode = "view" | "create" | "edit";

const checkColumns: DataTableColumn<Rule>[] = [
  { id: "name", header: rulesCopy.name, value: (row) => row.name },
  {
    id: "type",
    header: rulesCopy.type,
    value: (row) => rulesCopy.types[row.type],
  },
  {
    id: "types",
    header: rulesCopy.applicableTypes,
    value: (row) => row.applicable_types.join(", "),
  },
];

const fillColumns: DataTableColumn<Rule>[] = [
  { id: "name", header: rulesCopy.name, value: (row) => row.name },
  {
    id: "transform",
    header: rulesCopy.transform,
    value: (row) => row.transform_key ?? "",
  },
];

export function AdminRulesContent() {
  const { data: me, isPending: isMePending } = useMe();
  const rules = useRules();
  const [tab, setTab] = useState<Rule["action"]>("check");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [mode, setMode] = useState<Mode>("view");

  if (isMePending || rules.isPending) {
    return <Skeleton className="h-96 w-full" />;
  }

  if (rules.error) {
    return (
      <ErrorState
        description={rulesErrorMessage(rules.error)}
        onRetry={() => void rules.refetch()}
        title={rulesCopy.loadError}
        traceId={
          rules.error instanceof StandardApiError
            ? rules.error.traceId
            : undefined
        }
      />
    );
  }

  const canCreate = canCreateGlobalRule(me);
  const canEdit = canAttemptEditGlobalRule(me);
  const pane = (action: Rule["action"]) => (
    <RulesPane
      action={action}
      canCreate={canCreate}
      canEdit={canEdit}
      mode={mode}
      rules={(rules.data ?? []).filter((rule) => rule.action === action)}
      selectedId={selectedId}
      setMode={setMode}
      setSelectedId={setSelectedId}
    />
  );

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold">{rulesCopy.title}</h1>
        {canCreate ? (
          <Button
            onClick={() => {
              setSelectedId(null);
              setMode("create");
            }}
            type="button"
          >
            {rulesCopy.create}
          </Button>
        ) : null}
      </div>
      <Tabs
        onValueChange={(value) => {
          setTab(value as Rule["action"]);
          setSelectedId(null);
          setMode("view");
        }}
        value={tab}
      >
        <TabsList aria-label={rulesCopy.tabsLabel} variant="line">
          <TabsTrigger value="check">{rulesCopy.tabs.check}</TabsTrigger>
          <TabsTrigger value="fill">{rulesCopy.tabs.fill}</TabsTrigger>
        </TabsList>
        <TabsContent className="pt-4" value="check">
          {pane("check")}
        </TabsContent>
        <TabsContent className="pt-4" value="fill">
          {pane("fill")}
        </TabsContent>
      </Tabs>
    </div>
  );
}

type PaneProps = {
  action: Rule["action"];
  rules: Rule[];
  mode: Mode;
  selectedId: string | null;
  setSelectedId: (id: string | null) => void;
  setMode: (mode: Mode) => void;
  canEdit: boolean;
  canCreate: boolean;
};

function RulesPane(props: PaneProps) {
  const selected =
    props.rules.find((rule) => rule.id === props.selectedId) ?? null;
  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(26rem,2fr)_minmax(0,3fr)]">
      <div className="min-w-0">
        <RulesTable
          columns={props.action === "check" ? checkColumns : fillColumns}
          label={rulesCopy.tabs[props.action]}
          onSelect={(id) => {
            props.setSelectedId(id);
            props.setMode("view");
          }}
          rules={props.rules}
          selectedId={props.selectedId}
        />
      </div>
      <div className="min-w-0">
        <RuleCard {...props} rule={selected} />
      </div>
    </div>
  );
}

function RulesTable(props: {
  rules: Rule[];
  columns: DataTableColumn<Rule>[];
  label: string;
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  if (props.rules.length === 0) {
    return (
      <EmptyState
        description={rulesCopy.emptyDescription}
        title={rulesCopy.empty}
      />
    );
  }
  return (
    <DataTable
      columns={props.columns}
      data={props.rules}
      emptyMessage={rulesCopy.empty}
      getRowId={(row) => row.id}
      label={props.label}
      onRowActivate={(row) => props.onSelect(row.id)}
      selectedRowId={props.selectedId}
    />
  );
}

function RuleCard(props: PaneProps & { rule: Rule | null }) {
  const isForm =
    props.mode === "create" || (props.mode === "edit" && props.rule !== null);
  if (isForm) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>
            {props.mode === "create"
              ? rulesCopy.createTitle
              : rulesCopy.editTitle}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <RuleForm
            action={props.action}
            onCancel={() => props.setMode("view")}
            onSaved={(id) => {
              props.setSelectedId(id);
              props.setMode("view");
            }}
            rule={props.mode === "edit" ? (props.rule ?? undefined) : undefined}
          />
        </CardContent>
      </Card>
    );
  }
  if (!props.rule) {
    return (
      <EmptyState
        description={rulesCopy.emptyDescription}
        title={rulesCopy.empty}
      />
    );
  }
  return (
    <Card>
      <CardHeader>
        <CardTitle>{props.rule.name}</CardTitle>
        <p className="text-muted-foreground text-sm">
          {rulesCopy.types[props.rule.type]}
        </p>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {props.rule.description ? (
          <p className="text-sm">{props.rule.description}</p>
        ) : null}
        <p className="text-muted-foreground text-xs">
          {rulesCopy.appliesNotice}
        </p>
        <RuleCardActions
          canCreate={props.canCreate}
          canEdit={props.canEdit}
          onCopied={props.setSelectedId}
          onDeleted={() => {
            props.setSelectedId(null);
            props.setMode("view");
          }}
          onEdit={() => props.setMode("edit")}
          rule={props.rule}
        />
      </CardContent>
    </Card>
  );
}
