"use client";

import { useState } from "react";

import { ViewQueryFormDialog } from "./view-query-form-dialog";
import { ViewVersionDeleteDialog } from "./view-version-delete-dialog";
import type { CatalogView } from "@/entities/standard";
import { copy } from "@/shared/copy";
import { Button } from "@/shared/ui/button";

const viewsCopy = copy.catalogs.views;

type ViewWriteActionsProps = {
  catalogId: string;
  selectedView: CatalogView | null;
  existingNames: readonly string[];
  onSaved: (viewId: string) => void;
  onViewRemoved: () => void;
};

export function ViewWriteActions({
  catalogId,
  selectedView,
  existingNames,
  onSaved,
  onViewRemoved,
}: ViewWriteActionsProps) {
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [editingView, setEditingView] = useState<CatalogView | null>(null);
  // Kept apart from selectedView, which moves on once this query is removed.
  const [deletingView, setDeletingView] = useState<CatalogView | null>(null);

  return (
    <div className="flex flex-wrap gap-2">
      <Button onClick={() => setIsCreateOpen(true)} type="button">
        {viewsCopy.create}
      </Button>
      <Button
        disabled={selectedView === null}
        onClick={() => setEditingView(selectedView)}
        type="button"
        variant="outline"
      >
        {viewsCopy.edit}
      </Button>
      <Button
        disabled={selectedView === null}
        onClick={() => setDeletingView(selectedView)}
        type="button"
        variant="outline"
      >
        {viewsCopy.delete}
      </Button>
      <ViewQueryFormDialog
        catalogId={catalogId}
        existingNames={existingNames}
        onOpenChange={setIsCreateOpen}
        onSaved={onSaved}
        open={isCreateOpen}
      />
      {editingView ? (
        <ViewQueryFormDialog
          catalogId={catalogId}
          existingNames={existingNames}
          onOpenChange={(open) => {
            if (!open) {
              setEditingView(null);
            }
          }}
          onSaved={onSaved}
          open
          view={editingView}
        />
      ) : null}
      {deletingView ? (
        <ViewVersionDeleteDialog
          catalogId={catalogId}
          onClose={() => setDeletingView(null)}
          onViewRemoved={onViewRemoved}
          view={deletingView}
        />
      ) : null}
    </div>
  );
}
