import type { ReactNode } from "react";

import type { CatalogTable } from "../api/catalogs-api";
import { copy } from "@/shared/copy";
import { Badge } from "@/shared/ui/badge";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/shared/ui/card";

type CatalogTableCardProps = {
  table: CatalogTable;
  /** Feature-owned actions (edit / delete) rendered in the card corner. */
  actions?: ReactNode;
};

export function CatalogTableCard({ table, actions }: CatalogTableCardProps) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex flex-wrap items-center gap-2">
          <span>{table.display_name}</span>
          <Badge variant="outline">
            <span dir="ltr">{table.key}</span>
          </Badge>
          <span className="text-muted-foreground text-sm font-normal" dir="ltr">
            {table.alias}
          </span>
          {!table.is_active ? (
            <Badge variant="outline">{copy.catalogs.archivedBadge}</Badge>
          ) : null}
        </CardTitle>
        {table.description ? (
          <CardDescription>{table.description}</CardDescription>
        ) : null}
        {actions ? <CardAction>{actions}</CardAction> : null}
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="secondary">
            {copy.catalogs.tables.identityField}:{" "}
            <span dir="ltr">{`${table.key}_id`}</span>
          </Badge>
        </div>
      </CardContent>
    </Card>
  );
}
