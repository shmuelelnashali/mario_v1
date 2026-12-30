import { safeNextPath } from "./safe-next-path";

/** Build `/login` or `/login?next=…` with an open-redirect-safe next path. */
export function loginHref(next?: string | null): string {
  const safe = safeNextPath(next);
  if (safe === "/") {
    return "/login";
  }
  return `/login?next=${encodeURIComponent(safe)}`;
}
