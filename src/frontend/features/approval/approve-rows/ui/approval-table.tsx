"use client";

import { CheckIcon, Undo2Icon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";

import { approveRows } from "@/entities/dataset";
import { copy } from "@/shared/copy";
import { Button } from "@/shared/ui/button";
import { Checkbox } from "@/shared/ui/checkbox";

import { ReturnRowsDialog } from "./return-rows-dialog";

const text = copy.approvals;

const sentAtFormat = new Intl.DateTimeFormat("he-IL", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "Asia/Jerusalem",
});

type ApprovalRow = {
  row_id: string;
  sent_by: string;
  sent_at: string;
  /** In the order of `columns`. */
  values: string[];
};

type ApprovalTableProps = {
  datasetId: string;
  tableName: string;
  columns: string[];
  rows: ApprovalRow[];
};

/**
 * Rows of one target table that wait for approval. Each row is approved or
 * returned with one click, or many at once by marking them.
 */
export function ApprovalTable({
  datasetId,
  tableName,
  columns,
  rows,
}: ApprovalTableProps) {
  const router = useRouter();
  const [marked, setMarked] = useState<ReadonlySet<string>>(new Set());
  const [isPending, setIsPending] = useState(false);
  // The rows the return dialog is open for.
  const [returning, setReturning] = useState<string[] | null>(null);
  // Handled rows leave the list on refresh; forget their marks with them.
  const markedIds = rows
    .map((row) => row.row_id)
    .filter((id) => marked.has(id));
  const isAllMarked = markedIds.length === rows.length;

  const toggle = (rowId: string) => {
    const next = new Set(marked);
    if (!next.delete(rowId)) next.add(rowId);
    setMarked(next);
  };

  const approve = async (rowIds: string[]) => {
    setIsPending(true);
    try {
      const { approved, incomplete } = await approveRows(datasetId, rowIds);
      if (approved > 0) {
        toast.success(
          `${text.approvedPrefix} ${approved.toLocaleString()} ${text.approvedSuffix}`,
        );
      }
      if (incomplete > 0) {
        toast.error(`${incomplete.toLocaleString()} ${text.incompleteSuffix}`);
      }
      router.refresh();
    } catch {
      toast.error(text.approveFailed);
    } finally {
      setIsPending(false);
    }
  };

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-4">
        <h3 className="text-sm font-medium">{tableName}</h3>
        {markedIds.length > 0 ? (
          <div className="flex gap-2">
            <Button
              type="button"
              size="sm"
              disabled={isPending}
              onClick={() => {
                void approve(markedIds);
              }}
            >
              <CheckIcon aria-hidden />
              {isPending
                ? text.approving
                : `${text.approve} (${markedIds.length.toLocaleString()})`}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={isPending}
              onClick={() => {
                setReturning(markedIds);
              }}
            >
              <Undo2Icon aria-hidden />
              {`${text.return} (${markedIds.length.toLocaleString()})`}
            </Button>
          </div>
        ) : null}
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm whitespace-nowrap">
          <thead>
            <tr>
              <th className="w-8 p-2">
                <Checkbox
                  aria-label={text.selectAll}
                  checked={isAllMarked}
                  onCheckedChange={() => {
                    setMarked(
                      new Set(isAllMarked ? [] : rows.map((r) => r.row_id)),
                    );
                  }}
                />
              </th>
              <th className="p-2 text-start">{text.actions}</th>
              {columns.map((column) => (
                <th key={column} className="p-2 text-start">
                  {column}
                </th>
              ))}
              <th className="p-2 text-start">{text.sentBy}</th>
              <th className="p-2 text-start">{text.sentAt}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.row_id} className="border-border border-t">
                <td className="p-2">
                  <Checkbox
                    aria-label={text.selectRow}
                    checked={marked.has(row.row_id)}
                    onCheckedChange={() => {
                      toggle(row.row_id);
                    }}
                  />
                </td>
                <td className="p-2">
                  <div className="flex gap-1">
                    <Button
                      type="button"
                      size="xs"
                      disabled={isPending}
                      onClick={() => {
                        void approve([row.row_id]);
                      }}
                    >
                      <CheckIcon aria-hidden />
                      {text.approve}
                    </Button>
                    <Button
                      type="button"
                      size="xs"
                      variant="outline"
                      disabled={isPending}
                      onClick={() => {
                        setReturning([row.row_id]);
                      }}
                    >
                      <Undo2Icon aria-hidden />
                      {text.return}
                    </Button>
                  </div>
                </td>
                {columns.map((column, index) => (
                  <td key={column} className="max-w-60 truncate p-2">
                    {row.values[index]}
                  </td>
                ))}
                <td className="p-2">{row.sent_by}</td>
                <td className="p-2">
                  {sentAtFormat.format(new Date(row.sent_at))}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {returning ? (
        <ReturnRowsDialog
          datasetId={datasetId}
          rowIds={returning}
          onClose={() => {
            setReturning(null);
          }}
          onReturned={() => {
            router.refresh();
          }}
        />
      ) : null}
    </div>
  );
}
