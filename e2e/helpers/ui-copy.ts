/**
 * Re-export app copy for Playwright selectors so e2e does not hardcode Hebrew.
 * Relative import (Playwright does not resolve the `@/` alias).
 */
export { copy } from "../../src/frontend/shared/copy";
