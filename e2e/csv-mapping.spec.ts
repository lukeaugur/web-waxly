import { expect, test } from "@playwright/test";

test("custom CSV import field mapping and custom CSV export flow", async ({ page, request }) => {
  const uniqueName = `E2E Custom CSV Card ${Date.now()}`;

  await page.goto("/collection");
  await page.getByRole("button", { name: "Import CSV" }).click();

  const dialog = page.getByRole("dialog", { name: "Import CSV" });
  await expect(dialog).toBeVisible();

  await dialog.locator("textarea").fill(
    `Sport,Card Title,Cond,Paid,Current Price\nnba,${uniqueName},Near Mint,$10.00,$25.00`
  );
  await dialog.getByRole("button", { name: "Customize Fields" }).click();

  await expect(dialog.getByLabel("Source CSV column row 2")).toHaveValue("Card Title");
  await expect(dialog.getByLabel("Waxly target field row 2")).toHaveValue("name");

  await dialog.getByRole("button", { name: "Import Cards" }).click();
  await expect(page.getByText(uniqueName).first()).toBeVisible();

  // Open Export CSV -> Customize Fields
  await page.getByRole("button", { name: "Export CSV" }).click();
  const exportDialog = page.getByRole("dialog", { name: "Export CSV" });
  await expect(exportDialog).toBeVisible();
  await exportDialog.getByRole("button", { name: "Customize Fields" }).click();
  await expect(exportDialog.getByLabel("Export header for Card Name")).toBeVisible();
  await exportDialog.getByRole("button", { name: "Cancel" }).click();

  // Clean up created card
  const res = await request.get(`/api/cards?q=${encodeURIComponent(uniqueName)}`);
  const data = (await res.json()) as { cards: Array<{ id: string }> };
  for (const c of data.cards) {
    await request.delete(`/api/cards/${c.id}`);
  }
});
