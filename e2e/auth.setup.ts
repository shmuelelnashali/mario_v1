import { expect, test as setup } from "@playwright/test";
import path from "node:path";

import { copy } from "./helpers/ui-copy";

const authFile = path.join("e2e", ".auth", "user.json");

function e2eCredentials(): { email: string; password: string } {
  const email = process.env.E2E_ADMIN_EMAIL ?? process.env.SEED_ADMIN_EMAIL;
  const password =
    process.env.E2E_ADMIN_PASSWORD ?? process.env.SEED_ADMIN_PASSWORD;
  if (!email || !password) {
    throw new Error(
      "Set E2E_ADMIN_EMAIL and E2E_ADMIN_PASSWORD (or SEED_ADMIN_*) before e2e",
    );
  }
  return { email, password };
}

setup("authenticate as e2e admin", async ({ page }) => {
  const { email, password } = e2eCredentials();
  await page.goto("/login");
  await expect(
    page.getByRole("heading", { name: copy.auth.title }),
  ).toBeVisible();
  await page.getByLabel(copy.auth.email).fill(email);
  await page.getByLabel(copy.auth.password).fill(password);
  await page.getByRole("button", { name: copy.auth.submit }).click();
  await expect(page).not.toHaveURL(/\/login/);
  await page.context().storageState({ path: authFile });
});
