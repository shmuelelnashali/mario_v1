import "server-only";

import {
  getCurrentUser,
  type AuthenticatedUser,
} from "@/modules/identity/public";

/**
 * Hard UI gate for protected layouts/pages. Optimistic cookie checks live in
 * `proxy.ts`; this verifies the access token against the DB.
 *
 * Throws `UnauthorizedError` — do not `redirect()` from a Cache Components /
 * partial-prefetch shell (that loops instant-UI validation). Use
 * `LoginRedirect` in the layout instead.
 */
export async function requirePageUser(): Promise<AuthenticatedUser> {
  return getCurrentUser();
}
