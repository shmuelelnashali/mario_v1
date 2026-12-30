"use client";

import { useState, type ComponentProps } from "react";

import { ViewQueryForm } from "./view-query-form";
import { ViewQueryVersionPicker } from "./view-query-version-picker";
import {
  useIsCatalogViewWriting,
  type CatalogView,
  type CatalogViewVersion,
} from "@/entities/standard";

type ViewQueryEditorProps = Omit<
  ComponentProps<typeof ViewQueryForm>,
  "view" | "version"
> & {
  view: CatalogView;
  /** Newest first, as the API returns them. */
  versions: readonly CatalogViewVersion[];
};

export function ViewQueryEditor({
  view,
  versions,
  ...formProps
}: ViewQueryEditorProps) {
  const latest = versions[0] ?? view.latest_version;
  const [selected, setSelected] = useState(latest);
  const isWriting = useIsCatalogViewWriting(formProps.catalogId);

  return (
    <div className="flex flex-col gap-4">
      <ViewQueryVersionPicker
        isDisabled={isWriting}
        onSelect={setSelected}
        selectedId={selected.id}
        versions={versions}
      />
      {/* Remounting drops unsaved edits and errors of the previously shown version. */}
      <ViewQueryForm
        {...formProps}
        key={selected.id}
        version={selected}
        view={{ ...view, latest_version: latest }}
      />
    </div>
  );
}
