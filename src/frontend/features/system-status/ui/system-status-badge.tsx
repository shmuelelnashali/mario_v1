"use client";

import { useSystemHealth } from "../api/use-system-health";

export function SystemStatusBadge() {
  const healthQuery = useSystemHealth();

  if (healthQuery.isPending) {
    return <span className="text-foreground/60 text-sm">Checking…</span>;
  }

  if (healthQuery.isError) {
    return (
      <span className="text-foreground/60 text-sm">Health unavailable</span>
    );
  }

  return (
    <span className="text-foreground/80 text-sm">
      Status: {healthQuery.data.status}
    </span>
  );
}
