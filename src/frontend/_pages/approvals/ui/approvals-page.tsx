import Link from "next/link";
import { Suspense } from "react";

import { ApprovalTable } from "@/features/approval/approve-rows";
import { listPendingApprovals } from "@/modules/datasets/public";
import type { PendingApprovalDataset } from "@/modules/datasets/public";
import { copy } from "@/shared/copy";

import { ApprovalsPageLoading } from "./approvals-page-loading";

const text = copy.approvals;

/** What waits for the team lead's approval, file by file. */
export function ApprovalsPage() {
  return (
    <div className="flex w-full flex-col gap-4 px-6 py-6">
      <h1 className="text-foreground text-lg font-semibold tracking-tight">
        {text.title}
      </h1>
      <Suspense fallback={<ApprovalsPageLoading />}>
        <PendingApprovals />
      </Suspense>
    </div>
  );
}

async function PendingApprovals() {
  const pending = await listPendingApprovals();
  if (pending === null) {
    return <p className="text-muted-foreground">{text.forbidden}</p>;
  }
  if (pending.length === 0) {
    return <p className="text-muted-foreground">{text.empty}</p>;
  }
  return pending.map((dataset) => (
    <PendingDataset key={dataset.dataset_id} dataset={dataset} />
  ));
}

function PendingDataset({ dataset }: { dataset: PendingApprovalDataset }) {
  const shown = dataset.tables.reduce((sum, t) => sum + t.rows.length, 0);
  return (
    <section className="border-border flex flex-col gap-4 rounded-lg border p-4">
      <h2 className="font-semibold">
        <Link
          href={`/datasets/${dataset.dataset_id}`}
          title={text.openFile}
          className="underline-offset-4 hover:underline"
        >
          {dataset.dataset_name}
        </Link>{" "}
        <span className="text-muted-foreground text-sm font-normal">
          {dataset.catalog_name} · {dataset.total.toLocaleString()}{" "}
          {text.waiting}
          {shown < dataset.total
            ? ` · ${text.shownPrefix} ${shown.toLocaleString()} ${text.shownSuffix}`
            : null}
        </span>
      </h2>
      {dataset.tables.map((table) => (
        <ApprovalTable
          key={table.table_id}
          datasetId={dataset.dataset_id}
          tableName={table.table_name}
          columns={table.columns}
          rows={table.rows}
        />
      ))}
    </section>
  );
}
