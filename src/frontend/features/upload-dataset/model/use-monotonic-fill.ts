"use client";

import { useState } from "react";

export function useMonotonicFill(fill: number): number {
  const [maxFill, setMaxFill] = useState(fill);
  if (fill > maxFill) {
    setMaxFill(fill);
  }
  return Math.max(maxFill, fill);
}
