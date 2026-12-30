import { expect, test } from "@playwright/test";

import {
  addApprovedFieldToTable,
  addFieldValue,
  addValueToTree,
  createCatalog,
  createTable,
  openFieldCard,
  proposeAndApproveField,
  uniqueSuffix,
} from "./helpers/management";
import { copy } from "./helpers/ui-copy";

test.describe.configure({ mode: "serial" });

test("hierarchy editor: parent narrows child; clearing parent resets child", async ({
  page,
}) => {
  test.setTimeout(120_000);
  const suffix = uniqueSuffix();
  const catalogName = `hier-catalog-${suffix}`;
  const tableName = `hier-table-${suffix}`;
  const parentKey = `cat_${suffix}`;
  const childKey = `sub_${suffix}`;
  const parentLabel = `קטגוריה ${suffix}`;
  const childLabel = `תת קטגוריה ${suffix}`;

  const catalogId = await createCatalog(page, catalogName);
  await createTable(page, catalogId, tableName);

  await proposeAndApproveField(page, {
    catalogName,
    key: parentKey,
    labelHe: parentLabel,
  });
  await proposeAndApproveField(page, {
    catalogName,
    key: childKey,
    labelHe: childLabel,
  });

  await addApprovedFieldToTable(page, {
    catalogId,
    tableName,
    fieldLabel: parentLabel,
    fieldKey: parentKey,
    fillMode: "options",
  });
  await openFieldCard(page, parentLabel);
  await addFieldValue(page, "a", "אב א");
  await addFieldValue(page, "b", "אב ב");
  await addValueToTree(page, "אב א");
  await addValueToTree(page, "אב ב");

  await addApprovedFieldToTable(page, {
    catalogId,
    tableName,
    fieldLabel: childLabel,
    fieldKey: childKey,
    fillMode: "options",
    parentLabel,
  });
  await openFieldCard(page, childLabel);
  await addFieldValue(page, "a1", "ילד א1");
  await addFieldValue(page, "b1", "ילד ב1");
  await addValueToTree(page, "ילד א1", "אב א");
  await addValueToTree(page, "ילד ב1", "אב ב");

  const preview = page.getByRole("region", {
    name: copy.standard.editor.preview.title,
  });
  await expect(preview).toBeVisible();

  const parentSelect = preview.getByLabel(parentLabel, { exact: true });
  const childSelect = preview.getByLabel(childLabel, { exact: true });

  const writeRequests: string[] = [];
  page.on("request", (request) => {
    if (["POST", "PUT", "PATCH", "DELETE"].includes(request.method())) {
      writeRequests.push(`${request.method()} ${request.url()}`);
    }
  });

  await parentSelect.selectOption({ label: "אב א" });
  const optionsUnderA = await childSelect.locator("option").allTextContents();
  expect(optionsUnderA.some((text) => text.includes("ילד א1"))).toBe(true);
  expect(optionsUnderA.some((text) => text.includes("ילד ב1"))).toBe(false);

  await childSelect.selectOption({ label: "ילד א1" });
  await expect(childSelect).not.toHaveValue("");

  await parentSelect.selectOption({
    label: copy.standard.editor.preview.none,
  });
  await expect(childSelect).toHaveValue("");

  writeRequests.length = 0;
  await parentSelect.selectOption({ label: "אב ב" });
  await childSelect.selectOption({ label: "ילד ב1" });
  expect(writeRequests).toEqual([]);
});
