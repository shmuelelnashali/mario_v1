import { expect, test } from "@playwright/test";
import { checkA11y, injectAxe } from "axe-playwright";

import { copy } from "./helpers/ui-copy";

test("unauthenticated home redirects to login", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/login/);
  await expect(
    page.getByRole("heading", { name: copy.auth.title }),
  ).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
});

test("login page passes axe", async ({ page }) => {
  await page.goto("/login");
  await expect(
    page.getByRole("heading", { name: copy.auth.title }),
  ).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await injectAxe(page);
  await checkA11y(page);
});
