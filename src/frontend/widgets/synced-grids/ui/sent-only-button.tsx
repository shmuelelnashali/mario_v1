"use client";

import { ListFilterIcon, ListIcon } from "lucide-react";

import { copy } from "@/shared/copy";
import { Button } from "@/shared/ui/button";

const text = copy.processing.rowStatus;

type SentOnlyButtonProps = {
  isOn: boolean;
  onToggle: () => void;
};

/** Switches between the rows that wait for approval and every row. */
export function SentOnlyButton({ isOn, onToggle }: SentOnlyButtonProps) {
  return (
    <Button type="button" size="xs" variant="outline" onClick={onToggle}>
      {isOn ? <ListIcon aria-hidden /> : <ListFilterIcon aria-hidden />}
      {isOn ? text.showAll : text.sentOnly}
    </Button>
  );
}
