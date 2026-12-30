"use client";

import { useEffect, useState, type RefObject } from "react";

import { useDirection } from "@/shared/ui/direction";

type ScrollbarDirections = {
  viewport?: "ltr";
  content?: "rtl";
};

/**
 * Puts the vertical scrollbar of an RTL table on the physical right: the
 * viewport is LTR and its content stays RTL. Only while the columns fit,
 * because an LTR viewport that scrolls sideways would open at the last
 * column and break column virtualization; then the native RTL layout is kept.
 */
export function useRightScrollbar(
  scrollRef: RefObject<HTMLElement | null>,
  contentWidth: number,
): ScrollbarDirections {
  const isRtl = useDirection() === "rtl";
  const [isOverflowingSideways, setIsOverflowingSideways] = useState(false);

  useEffect(() => {
    const element = scrollRef.current;
    if (!element) {
      return;
    }
    const observer = new ResizeObserver(() => {
      setIsOverflowingSideways(element.clientWidth < contentWidth);
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [scrollRef, contentWidth]);

  if (!isRtl || isOverflowingSideways) {
    return {};
  }
  return { viewport: "ltr", content: "rtl" };
}
