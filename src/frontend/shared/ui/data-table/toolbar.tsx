import { SearchIcon } from "lucide-react";

import { copy } from "@/shared/copy";
import { Input } from "@/shared/ui/input";

type DataTableToolbarProps = {
  searchLabel: string;
  search: string;
  onSearchChange: (value: string) => void;
  shownCount: number;
  totalCount: number;
};

export function DataTableToolbar({
  searchLabel,
  search,
  onSearchChange,
  shownCount,
  totalCount,
}: DataTableToolbarProps) {
  return (
    <div className="flex h-8 items-center justify-between gap-3">
      <div className="relative w-full max-w-xs min-w-0">
        <SearchIcon
          aria-hidden
          className="text-muted-foreground pointer-events-none absolute start-2.5 top-1/2 size-4 -translate-y-1/2"
        />
        <Input
          aria-label={searchLabel}
          className="ps-8"
          onChange={(event) => onSearchChange(event.target.value)}
          placeholder={searchLabel}
          type="search"
          value={search}
        />
      </div>
      <p
        aria-live="polite"
        className="text-muted-foreground shrink-0 text-sm whitespace-nowrap"
      >
        {copy.dataTable.results}: {shownCount}
        {shownCount === totalCount ? "" : ` / ${totalCount}`}
      </p>
    </div>
  );
}
