"use client";

import { useState } from "react";

import type { PatchTableRouteBody, TableRoute } from "@/entities/standard";
import { copy } from "@/shared/copy";
import type { ConditionsV1 } from "@/shared/lib/conditions";
import { Button } from "@/shared/ui/button";
import { ConditionsEditor } from "@/shared/ui/conditions-editor";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { Switch } from "@/shared/ui/switch";

const routesCopy = copy.rules.routes;

type TableRouteCardProps = {
  route: TableRoute;
  isEditable: boolean;
  isPending: boolean;
  onSave: (body: PatchTableRouteBody) => Promise<void>;
  onRemove: () => Promise<void>;
};

/** One routing rule of a target table: name, order, on / off and conditions. */
export function TableRouteCard({
  route,
  isEditable,
  isPending,
  onSave,
  onRemove,
}: TableRouteCardProps) {
  const [rank, setRank] = useState(String(route.rank));
  const [isActive, setIsActive] = useState(route.is_active);
  const [conditions, setConditions] = useState<ConditionsV1>(route.conditions);
  const isLocked = !isEditable || isPending;

  return (
    <li className="flex flex-col gap-3 rounded-lg border px-3 py-3 text-sm">
      <div className="flex items-start justify-between gap-2">
        <span className="font-medium">{route.name ?? routesCopy.unnamed}</span>
        {isEditable ? (
          <Button
            onClick={() => void onRemove()}
            size="sm"
            type="button"
            variant="ghost"
          >
            {routesCopy.remove}
          </Button>
        ) : null}
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        <div className="flex flex-col gap-1">
          <Label htmlFor={`route-rank-${route.id}`}>{routesCopy.rank}</Label>
          <Input
            disabled={isLocked}
            id={`route-rank-${route.id}`}
            onChange={(event) => setRank(event.target.value)}
            type="number"
            value={rank}
          />
        </div>
        <div className="flex items-end gap-2">
          <Switch
            checked={isActive}
            disabled={isLocked}
            id={`route-active-${route.id}`}
            onCheckedChange={setIsActive}
          />
          <Label htmlFor={`route-active-${route.id}`}>
            {routesCopy.active}
          </Label>
        </div>
      </div>
      <ConditionsEditor
        disabled={isLocked}
        onChange={setConditions}
        readOnly={!isEditable}
        value={conditions}
      />
      {isEditable ? (
        <Button
          disabled={isPending}
          onClick={() =>
            void onSave({
              rank: Number(rank) || 0,
              is_active: isActive,
              conditions,
            })
          }
          size="sm"
          type="button"
        >
          {isPending ? copy.rules.saving : routesCopy.save}
        </Button>
      ) : null}
    </li>
  );
}
