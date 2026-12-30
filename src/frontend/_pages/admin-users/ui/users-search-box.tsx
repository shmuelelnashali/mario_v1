"use client";

import { useState } from "react";

import { copy } from "@/shared/copy";
import { Input } from "@/shared/ui/input";

const adminCopy = copy.adminUsers;

type UsersSearchBoxProps = {
  initialValue: string;
  onCommit: (value: string) => void;
};

/** Remount with a new `key` when the URL `q` changes so the draft stays in sync. */
export function UsersSearchBox({
  initialValue,
  onCommit,
}: UsersSearchBoxProps) {
  const [draft, setDraft] = useState(initialValue);

  return (
    <Input
      aria-label={adminCopy.search}
      className="max-w-sm"
      onBlur={() => onCommit(draft)}
      onChange={(event) => setDraft(event.target.value)}
      onKeyDown={(event) => {
        if (event.key === "Enter") {
          onCommit(draft);
        }
      }}
      placeholder={adminCopy.search}
      value={draft}
    />
  );
}
