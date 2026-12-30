import { expect, type Page } from "@playwright/test";

import { copy } from "./ui-copy";

/** Unique suffix so parallel/serial runs do not collide on keys/names. */
export function uniqueSuffix(): string {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

/** English technical key from a display label (hyphens → underscores). */
function toTechnicalKey(label: string): string {
  const normalized = label
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, "_")
    .replace(/^_+|_+$/g, "");
  const withLetter = /^[a-z]/.test(normalized) ? normalized : `r_${normalized}`;
  return withLetter.slice(0, 63);
}

/** A new table's key has 19 characters at most; its label ends in the suffix. */
function toTableKey(label: string): string {
  return `t_${toTechnicalKey(label).slice(-17)}`;
}

export async function createCatalog(
  page: Page,
  displayName: string,
): Promise<string> {
  const key = toTechnicalKey(displayName);
  await page.goto("/catalogs");
  await page
    .getByRole("button", { name: copy.catalogs.create.ariaAdd })
    .first()
    .click();
  await expect(
    page.getByRole("heading", { name: copy.catalogs.create.title }),
  ).toBeVisible();
  await page.getByLabel(copy.catalogs.form.key, { exact: true }).fill(key);
  await page.getByLabel(copy.catalogs.form.alias).fill(key);
  await page
    .getByLabel(copy.catalogs.form.displayName, { exact: true })
    .fill(displayName);
  await page.getByRole("button", { name: copy.catalogs.create.submit }).click();
  await expect(page).toHaveURL(/\/catalogs\/[^/]+$/);
  const match = /\/catalogs\/([^/?#]+)/.exec(page.url());
  if (!match?.[1]) {
    throw new Error(`Expected catalog URL after create, got ${page.url()}`);
  }
  return match[1];
}

export async function createTable(
  page: Page,
  catalogId: string,
  displayName: string,
) {
  const key = toTableKey(displayName);
  await page.goto(`/catalogs/${catalogId}/tables`);
  await page.getByRole("button", { name: copy.catalogs.tables.add }).click();
  await expect(
    page.getByRole("heading", {
      name: copy.catalogs.tables.createDialog.title,
    }),
  ).toBeVisible();
  await page
    .getByLabel(copy.catalogs.tables.form.key, { exact: true })
    .fill(key);
  await page.getByLabel(copy.catalogs.tables.form.alias).fill(key);
  await page
    .getByLabel(copy.catalogs.tables.form.displayName, { exact: true })
    .fill(displayName);
  await page.getByRole("button", { name: copy.common.create }).click();
  await expect(
    page.getByRole("heading", {
      name: copy.catalogs.tables.createDialog.title,
    }),
  ).toBeHidden({ timeout: 30_000 });
  await expect(
    page.getByText(displayName, { exact: true }).first(),
  ).toBeVisible();
}

export async function proposeAndApproveField(
  page: Page,
  input: {
    catalogName: string;
    key: string;
    labelHe: string;
  },
): Promise<void> {
  const library = copy.standard.library;
  await page.goto("/admin/field-library");
  await page.getByRole("button", { name: library.propose.action }).click();
  await expect(
    page.getByRole("heading", { name: library.propose.title }),
  ).toBeVisible();
  await page
    .getByLabel(library.propose.catalog)
    .selectOption({ label: input.catalogName });
  await page.getByLabel(library.key).fill(input.key);
  await page.getByLabel(library.labelHe).fill(input.labelHe);
  await page.getByRole("button", { name: library.propose.submit }).click();
  await expect(
    page.getByRole("heading", { name: library.propose.title }),
  ).toBeHidden({ timeout: 30_000 });

  await page.getByText(input.labelHe, { exact: true }).first().click();
  await page.getByRole("button", { name: library.approve }).click();
  // Status filter stays on «proposed», so the row vanishes; the open card shows
  // no status once approved, and offers retiring the field.
  await expect(
    page.getByRole("button", { name: library.retire.action }),
  ).toBeVisible({ timeout: 30_000 });
}

export async function addApprovedFieldToTable(
  page: Page,
  input: {
    catalogId: string;
    tableName: string;
    fieldLabel: string;
    fieldKey: string;
    fillMode: "manual" | "options";
    parentLabel?: string;
  },
): Promise<void> {
  const add = copy.standard.editor.add;
  const form = copy.standard.editor.form;
  await page.goto(`/catalogs/${input.catalogId}/fields`);
  await page
    .getByLabel(copy.standard.fields.selectTable)
    .selectOption({ label: input.tableName });
  await page.getByRole("button", { name: add.action }).click();
  await expect(page.getByRole("heading", { name: add.title })).toBeVisible();
  await page
    .getByRole("list", { name: add.pickLabel })
    .locator("button")
    .filter({ has: page.locator(`code:text-is("${input.fieldKey}")`) })
    .click();
  await page.getByRole("button", { name: add.next }).click();
  await page
    .getByLabel(form.fillMode)
    .selectOption(input.fillMode === "options" ? "options" : "manual");
  if (input.parentLabel) {
    await page
      .getByLabel(form.parent)
      .selectOption({ label: input.parentLabel });
  }
  await page.getByRole("button", { name: add.submit }).click();
  await expect(page.getByRole("heading", { name: add.title })).toBeHidden({
    timeout: 30_000,
  });
  await expect(page.getByText(input.fieldLabel).first()).toBeVisible();
}

export async function openFieldCard(
  page: Page,
  fieldLabel: string,
): Promise<void> {
  await page
    .getByRole("table", { name: copy.standard.fields.tableLabel })
    .getByRole("row", {
      name: new RegExp(fieldLabel.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")),
    })
    .click();
  await expect(
    page.getByRole("tab", { name: copy.standard.editor.card.tabs.values }),
  ).toBeVisible({ timeout: 15_000 });
}

export async function addFieldValue(
  page: Page,
  code: string,
  labelHe: string,
): Promise<void> {
  const values = copy.standard.editor.values;
  await page
    .getByRole("tab", { name: copy.standard.editor.card.tabs.values })
    .click();
  const region = page.getByRole("region", { name: values.title, exact: true });
  await expect(region).toBeVisible();
  await region.getByLabel(values.code).fill(code);
  await region.getByLabel(values.label).fill(labelHe);
  await region.getByRole("button", { name: values.add }).click();
  await expect(region.getByText(labelHe, { exact: true })).toBeVisible({
    timeout: 30_000,
  });
  // The form resets after the refetch settles; wait so the next fill is not wiped.
  await expect(region.getByLabel(values.code)).toHaveValue("");
}

export async function addValueToTree(
  page: Page,
  valueLabel: string,
  underParentLabel?: string,
): Promise<void> {
  const tree = copy.standard.editor.tree;
  await page
    .getByRole("tab", { name: copy.standard.editor.card.tabs.values })
    .click();
  const treeRegion = page.getByRole("region", { name: tree.title });
  await expect(treeRegion).toBeVisible();
  const section = underParentLabel
    ? treeRegion
        .locator("section")
        .filter({ hasText: `${tree.underParent} ${underParentLabel}` })
    : treeRegion.locator("section").filter({ hasText: tree.rootGroup }).first();
  const picker = section.getByLabel(new RegExp(tree.pickValue));
  await picker.selectOption({ label: valueLabel });
  await section.getByRole("button", { name: tree.addNode }).click();
  await expect(
    section.getByRole("button", { name: `${tree.removeNode} ${valueLabel}` }),
  ).toBeVisible({ timeout: 30_000 });
  // The picker resets after the refetch settles; wait so the next selection sticks.
  await expect(picker).toHaveValue("");
}

export async function openCatalogViews(
  page: Page,
  catalogId: string,
): Promise<void> {
  const views = copy.catalogs.views;
  await page.goto(`/catalogs/${catalogId}/views`);
  await expect(
    page.getByRole("heading", { name: views.title, exact: true }),
  ).toBeVisible();
}
