import { expect, test } from "@playwright/test";

import { addViewFields, createCatalogView } from "./helpers/catalog-views";
import {
  addApprovedFieldToTable,
  addFieldValue,
  addValueToTree,
  createCatalog,
  createTable,
  openCatalogViews,
  openFieldCard,
  proposeAndApproveField,
  uniqueSuffix,
} from "./helpers/management";
import { copy } from "./helpers/ui-copy";

test.describe.configure({ mode: "serial" });

test("management happy path: catalog → library → hierarchy → VIEW query", async ({
  page,
}) => {
  test.setTimeout(180_000);
  const suffix = uniqueSuffix();
  const catalogName = `e2e-catalog-${suffix}`;
  const tableA = `buildings-${suffix}`;
  const regionKey = `region_${suffix}`;
  const cityKey = `city_${suffix}`;
  const noteKey = `note_${suffix}`;
  const regionLabel = `אזור ${suffix}`;
  const cityLabel = `עיר ${suffix}`;
  const noteLabel = `הערה ${suffix}`;

  const catalogId = await createCatalog(page, catalogName);

  await createTable(page, catalogId, tableA);

  await proposeAndApproveField(page, {
    catalogName,
    key: regionKey,
    labelHe: regionLabel,
  });
  await proposeAndApproveField(page, {
    catalogName,
    key: cityKey,
    labelHe: cityLabel,
  });
  await proposeAndApproveField(page, {
    catalogName,
    key: noteKey,
    labelHe: noteLabel,
  });

  await addApprovedFieldToTable(page, {
    catalogId,
    tableName: tableA,
    fieldLabel: regionLabel,
    fieldKey: regionKey,
    fillMode: "options",
  });
  await openFieldCard(page, regionLabel);
  await addFieldValue(page, "north", "צפון");
  await addFieldValue(page, "south", "דרום");
  await addValueToTree(page, "צפון");
  await addValueToTree(page, "דרום");

  await addApprovedFieldToTable(page, {
    catalogId,
    tableName: tableA,
    fieldLabel: cityLabel,
    fieldKey: cityKey,
    fillMode: "options",
    parentLabel: regionLabel,
  });
  await openFieldCard(page, cityLabel);
  await addFieldValue(page, "haifa", "חיפה");
  await addFieldValue(page, "beer", "באר שבע");
  await addValueToTree(page, "חיפה", "צפון");
  await addValueToTree(page, "באר שבע", "דרום");

  await expect(
    page.getByRole("region", {
      name: copy.standard.editor.preview.title,
    }),
  ).toBeVisible();

  await addApprovedFieldToTable(page, {
    catalogId,
    tableName: tableA,
    fieldLabel: noteLabel,
    fieldKey: noteKey,
    fillMode: "manual",
  });

  const views = copy.catalogs.views;
  const viewName = `E2E_${suffix.toUpperCase()}_VIEW`;
  await addViewFields(page, catalogId, tableA);
  await openCatalogViews(page, catalogId);
  await expect(page.getByText(views.empty)).toBeVisible();
  await createCatalogView(page, {
    name: viewName,
    alias: "Buildings view",
    tableName: tableA,
  });
  await expect(page).toHaveURL(/[?&]view=/);
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Buildings view" }),
  ).toBeVisible();
  await expect(
    page
      .getByRole("list", { name: views.details.includedFields })
      .getByText(noteLabel),
  ).toBeVisible();

  await page.getByRole("button", { name: views.edit }).click();
  const editor = page.getByRole("dialog", { name: views.form.editTitle });
  await editor
    .getByLabel(views.form.alias, { exact: true })
    .fill("Edited view");
  await editor.getByRole("button", { name: copy.common.save }).click();
  const review = page.getByRole("alertdialog", {
    name: views.form.changesTitle,
  });
  await expect(review.getByText("Edited view")).toBeVisible();
  await review.getByRole("button", { name: views.form.changesConfirm }).click();
  await expect(
    page.getByRole("heading", { name: "Edited view" }),
  ).toBeVisible();

  for (const remaining of ["Buildings view", null]) {
    await page.getByRole("button", { name: views.delete }).click();
    const removal = page.getByRole("alertdialog", {
      name: views.deleteVersion.title,
    });
    await expect(removal.getByLabel(views.form.version)).toBeVisible();
    await removal.getByRole("button", { name: copy.common.delete }).click();
    await expect(removal).toBeHidden({ timeout: 30_000 });
    if (remaining) {
      await expect(
        page.getByRole("heading", { name: remaining }),
      ).toBeVisible();
    }
  }
  await expect(page.getByText(views.empty)).toBeVisible();
  await expect(page).not.toHaveURL(/[?&]view=/);
});
