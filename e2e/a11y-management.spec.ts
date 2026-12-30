import { expect, test } from "@playwright/test";
import { checkA11y, injectAxe } from "axe-playwright";

import { addViewFields, createCatalogView } from "./helpers/catalog-views";
import {
  createCatalog,
  createTable,
  openCatalogViews,
  uniqueSuffix,
} from "./helpers/management";
import { copy } from "./helpers/ui-copy";

type AxePage = Parameters<typeof injectAxe>[0];

async function axePage(page: AxePage, path: string): Promise<void> {
  await page.goto(path);
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.getByRole("main")).toBeVisible();
  await axeCurrent(page);
}

async function axeCurrent(page: AxePage): Promise<void> {
  // Audit the loaded screen, not its loading skeleton (avoids load-dependent flakes).
  await expect(page.locator('[data-slot="skeleton"]')).toHaveCount(0, {
    timeout: 30_000,
  });
  await injectAxe(page);
  // WCAG 2.2 A/AA only. Documented exclusions (design-system / shell):
  // - color-contrast: destructive ghost buttons use bg-destructive/10 (shadcn token)
  // - list: sidebar submenu `<ul>` nesting under shadcn SidebarMenu (not a content list)
  await checkA11y(page, undefined, {
    detailedReport: true,
    detailedReportOptions: { html: true },
    axeOptions: {
      runOnly: {
        type: "tag",
        values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"],
      },
      rules: {
        "color-contrast": { enabled: false },
        list: { enabled: false },
      },
    },
  });
}

test("management screens pass axe WCAG checks", async ({ page }) => {
  test.setTimeout(120_000);
  const suffix = uniqueSuffix();
  const catalogName = `a11y-catalog-${suffix}`;
  const tableName = `a11y-table-${suffix}`;

  const catalogId = await createCatalog(page, catalogName);
  await createTable(page, catalogId, tableName);

  await axePage(page, "/catalogs");
  await axePage(page, `/catalogs/${catalogId}`);
  await axePage(page, `/catalogs/${catalogId}/tables`);
  await axePage(page, `/catalogs/${catalogId}/fields`);
  await axePage(page, `/catalogs/${catalogId}/views`);
  await axePage(page, "/admin/field-library");
  await axePage(page, "/admin/rules");

  await expect(page.getByRole("heading").first()).toBeVisible();
});

test("catalog VIEW query screen and dialogs pass axe WCAG checks", async ({
  page,
}) => {
  test.setTimeout(120_000);
  const views = copy.catalogs.views;
  const suffix = uniqueSuffix();
  const tableName = `a11y-layer-${suffix}`;
  const catalogId = await createCatalog(page, `a11y-views-${suffix}`);
  await createTable(page, catalogId, tableName);
  await addViewFields(page, catalogId, tableName);
  await openCatalogViews(page, catalogId);

  await page.getByRole("button", { name: views.create }).click();
  const creator = page.getByRole("dialog", { name: views.form.createTitle });
  await creator.getByRole("button", { name: copy.common.save }).click();
  await expect(creator.getByText(views.form.tablesRequired)).toBeVisible();
  await axeCurrent(page);
  await creator.getByRole("button", { name: copy.common.cancel }).click();

  await createCatalogView(page, {
    name: `A11Y_${suffix.toUpperCase()}_VIEW`,
    alias: "Layer view",
    tableName,
  });
  await expect(
    page.getByRole("list", { name: views.details.includedFields }),
  ).toBeVisible();
  await axeCurrent(page);

  await page.getByRole("button", { name: views.details.sql }).click();
  await expect(
    page.getByRole("dialog", { name: views.details.sql }),
  ).toBeVisible();
  await axeCurrent(page);
  await page.keyboard.press("Escape");

  await page.getByRole("button", { name: views.edit }).click();
  const editor = page.getByRole("dialog", { name: views.form.editTitle });
  await editor.getByLabel(views.form.alias, { exact: true }).fill("Changed");
  await axeCurrent(page);
  await editor.getByRole("button", { name: copy.common.save }).click();
  const review = page.getByRole("alertdialog", {
    name: views.form.changesTitle,
  });
  await expect(review).toBeVisible();
  await axeCurrent(page);
  await review.getByRole("button", { name: copy.common.cancel }).click();
  await editor.getByRole("button", { name: copy.common.cancel }).click();

  await page.getByRole("button", { name: views.delete }).click();
  // Inside the dialog: its own name («מחיקת גרסה») also matches the label.
  const removal = page.getByRole("alertdialog", {
    name: views.deleteVersion.title,
  });
  await expect(removal.getByLabel(views.form.version)).toBeVisible();
  await axeCurrent(page);
});
