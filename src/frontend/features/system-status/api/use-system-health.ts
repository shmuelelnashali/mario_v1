"use client";

import { useQuery } from "@tanstack/react-query";

import { fetchSystemHealth, systemHealthQueryKey } from "@/entities/system";

export function useSystemHealth() {
  return useQuery({
    queryKey: systemHealthQueryKey,
    queryFn: fetchSystemHealth,
  });
}
