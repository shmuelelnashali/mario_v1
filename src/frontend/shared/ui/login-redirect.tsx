"use client";

import { useEffect } from "react";

type LoginRedirectProps = {
  href: string;
};

/**
 * Hard navigation to login. Prefer this over `redirect()` inside `(app)/layout`
 * under Cache Components + partial prefetching — a server `NEXT_REDIRECT` during
 * instant-UI validation retries forever (thousands of /login remounts).
 */
export function LoginRedirect({ href }: LoginRedirectProps) {
  useEffect(() => {
    if (window.location.pathname === "/login") {
      return;
    }
    window.location.replace(href);
  }, [href]);

  return <div aria-busy="true" className="bg-background min-h-svh" />;
}
