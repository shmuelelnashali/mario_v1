import { ArrowDownIcon, ArrowUpIcon, ChevronsUpDownIcon } from "lucide-react";

import { cn } from "@/shared/lib/utils";

export type SortDirection = false | "asc" | "desc";

type DataTableColumnHeaderProps = {
  label: string;
  /** `undefined` = the column is not sortable (plain label). */
  sorted?: SortDirection;
  onToggleSort?: ((event: unknown) => void) | undefined;
};

export function DataTableColumnHeader({
  label,
  sorted,
  onToggleSort,
}: DataTableColumnHeaderProps) {
  if (sorted === undefined) {
    return <span className="truncate">{label}</span>;
  }

  const SortIcon =
    sorted === "asc"
      ? ArrowUpIcon
      : sorted === "desc"
        ? ArrowDownIcon
        : ChevronsUpDownIcon;

  return (
    <button
      className="hover:text-foreground focus-visible:ring-ring -mx-1 flex min-w-0 items-center gap-1 rounded-sm px-1 py-0.5 outline-hidden focus-visible:ring-2"
      onClick={onToggleSort}
      type="button"
    >
      <span className="truncate">{label}</span>
      <SortIcon
        aria-hidden
        className={cn("size-3.5 shrink-0", sorted ? "" : "opacity-50")}
      />
    </button>
  );
}
