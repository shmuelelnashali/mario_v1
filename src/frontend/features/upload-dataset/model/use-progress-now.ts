"use client";

import { useEffect, useState } from "react";

export function useProgressNow(isEnabled: boolean): number {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [isTrackedEnabled, setIsTrackedEnabled] = useState(isEnabled);

  if (isEnabled !== isTrackedEnabled) {
    setIsTrackedEnabled(isEnabled);
    if (isEnabled) {
      // eslint-disable-next-line react-hooks/purity -- the first progress frame must show elapsed time, not the clock from dialog mount
      setNowMs(Date.now());
    }
  }

  useEffect(() => {
    if (!isEnabled) {
      return;
    }
    const timer = setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => {
      clearInterval(timer);
    };
  }, [isEnabled]);

  return nowMs;
}
