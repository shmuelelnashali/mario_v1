"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { TableRouteCard } from "./table-route-card";
import {
  invalidateStandardOnStale,
  rulesErrorMessage,
  useCreateTableRoute,
  useDeleteTableRoute,
  usePatchTableRoute,
  useTableRoutes,
} from "@/entities/standard";
import { copy } from "@/shared/copy";
import type { ConditionsV1 } from "@/shared/lib/conditions";
import { Button } from "@/shared/ui/button";
import { ConditionsEditor } from "@/shared/ui/conditions-editor";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/shared/ui/dialog";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";

const routesCopy = copy.rules.routes;

type TableAssignmentRulesProps = {
  catalogId: string;
  catalogTableId: string;
  isEditable: boolean;
};

/** Routes that send a work row to the selected target table, first match by rank wins. */
export function TableAssignmentRules({
  catalogId,
  catalogTableId,
  isEditable,
}: TableAssignmentRulesProps) {
  const queryClient = useQueryClient();
  const routes = useTableRoutes(catalogId);
  const create = useCreateTableRoute({ catalogId });
  const patch = usePatchTableRoute({ catalogId });
  const remove = useDeleteTableRoute({ catalogId });
  const [isOpen, setIsOpen] = useState(false);
  const [name, setName] = useState("");
  const [conditions, setConditions] = useState<ConditionsV1>([]);
  const [error, setError] = useState<string | null>(null);

  const tableRoutes = (routes.data ?? []).filter(
    (route) => route.catalog_table_id === catalogTableId,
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

  async function add() {
    await withError(async () => {
      await create.mutateAsync({
        catalog_table_id: catalogTableId,
        name: name.trim() === "" ? null : name.trim(),
        conditions,
      });
      setIsOpen(false);
      setName("");
      setConditions([]);
    });
  }

  return (
    <section className="flex flex-col gap-2 rounded-lg border p-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-medium">{routesCopy.title}</h3>
        {isEditable ? (
          <Button
            onClick={() => setIsOpen(true)}
            size="sm"
            type="button"
            variant="outline"
          >
            {routesCopy.add}
          </Button>
        ) : null}
      </div>
      <p className="text-muted-foreground text-xs">{routesCopy.description}</p>
      {tableRoutes.length === 0 ? (
        <p className="text-muted-foreground text-sm">{routesCopy.empty}</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {tableRoutes.map((route) => (
            <TableRouteCard
              isEditable={isEditable}
              isPending={patch.isPending}
              key={`${route.id}-${route.row_version}`}
              onRemove={() =>
                withError(() => remove.mutateAsync({ id: route.id }))
              }
              onSave={(body) =>
                withError(() =>
                  patch.mutateAsync({
                    id: route.id,
                    rowVersion: route.row_version,
                    body,
                  }),
                )
              }
              route={route}
            />
          ))}
        </ul>
      )}
      {error ? (
        <p className="text-destructive text-sm" role="alert">
          {error}
        </p>
      ) : null}
      <Dialog onOpenChange={setIsOpen} open={isOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{routesCopy.addTitle}</DialogTitle>
          </DialogHeader>
          <div className="flex flex-col gap-1">
            <Label htmlFor="route-name">{routesCopy.name}</Label>
            <Input
              id="route-name"
              onChange={(event) => setName(event.target.value)}
              value={name}
            />
          </div>
          <div className="flex flex-col gap-2">
            <p className="text-sm font-medium">{copy.rules.link.conditions}</p>
            <ConditionsEditor onChange={setConditions} value={conditions} />
          </div>
          <DialogFooter>
            <Button
              disabled={create.isPending}
              onClick={() => void add()}
              type="button"
            >
              {routesCopy.confirmAdd}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}
