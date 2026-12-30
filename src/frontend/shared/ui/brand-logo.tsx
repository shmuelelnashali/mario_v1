import Image from "next/image";

import { copy } from "@/shared/copy";
import { cn } from "@/shared/lib/utils";

type BrandLogoProps = {
  className?: string;
  /** Intrinsic layout box; image keeps aspect ratio inside. */
  size?: number;
  priority?: boolean;
};

export function BrandLogo({
  className,
  size = 32,
  priority = false,
}: BrandLogoProps) {
  return (
    <Image
      alt={copy.brand.logoAlt}
      className={cn("h-auto w-auto object-contain", className)}
      height={size}
      priority={priority}
      src="/mario-logo.png"
      width={size}
    />
  );
}
