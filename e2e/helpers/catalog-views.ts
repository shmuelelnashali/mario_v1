import { expect, type APIResponse, type Page } from "@playwright/test";

import { copy } from "./ui-copy";

const viewsCopy = copy.catalogs.views;
const formCopy = viewsCopy.form;

const VIEW_FIELDS = [
  { key: "entity_id", dataType: "text" },
  { key: "last_update_mizpe", dataType: "date" },
  { key: "e2e_geometry", dataType: "wkt" },
] as const;

async function readJson<T>(response: APIResponse): Promise<T> {
  expect(response.ok(), await response.text()).toBe(true);
  return (await response.json()) as T;
}

/** Adds the fields a VIEW query requires to one catalog table. */
export async function addViewFields(
  page: Page,
  catalogId: string,
  tableName: string,
): Promise<void> {
  const tables = await readJson<{
    items: { id: string; display_name: string }[];
  }>(await page.request.get(`/api/catalogs/${catalogId}/tables`));
  const definitions = await readJson<{
    items: { id: string; key: string }[];
  }>(await page.request.get("/api/field-definitions"));
  const table = tables.items.find((item) => item.display_name === tableName);
  if (!table) {
    throw new Error(`Missing catalog table ${tableName}`);
  }
  for (const field of VIEW_FIELDS) {
    const definition = definitions.items.find((item) => item.key === field.key);
    if (!definition) {
      throw new Error(`Missing field ${field.key}; run pnpm seed-e2e`);
    }
    await readJson(
      await page.request.post(`/api/catalogs/${catalogId}/fields`, {
        data: {
          catalog_table_id: table.id,
          field_definition_id: definition.id,
          data_type: field.dataType,
        },
      }),
    );
  }
}

export async function createCatalogView(
  page: Page,
  input: { name: string; alias: string; tableName: string },
): Promise<void> {
  await page.getByRole("button", { name: viewsCopy.create }).click();
  const dialog = page.getByRole("dialog", { name: formCopy.createTitle });
  await dialog.getByLabel(formCopy.name, { exact: true }).fill(input.name);
  await dialog.getByLabel(formCopy.alias, { exact: true }).fill(input.alias);
  await dialog
    .getByLabel(formCopy.description, { exact: true })
    .fill("First line\nSecond line");
  await dialog
    .getByRole("button", { name: input.tableName, exact: true })
    .click();
  await dialog.getByRole("button", { name: formCopy.addAllFields }).click();
  await dialog
    .getByLabel(formCopy.geometry, { exact: true })
    .selectOption("e2e_geometry");
  await dialog.getByRole("button", { name: formCopy.generate }).click();
  await expect(dialog.getByLabel(formCopy.sql, { exact: true })).toHaveValue(
    new RegExp(`CREATE VIEW ${input.name}`),
  );
  await dialog.getByRole("button", { name: copy.common.save }).click();
  await expect(dialog).toBeHidden({ timeout: 30_000 });
  await expect(
    page.getByRole("button", { name: `${input.alias} - ${input.name}` }),
  ).toHaveAttribute("aria-pressed", "true");
}
