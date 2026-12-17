import { expect, test } from "@playwright/test";

test("creates a binder, bulk-moves a card into it, filters by binder, and cleans up", async ({
  page,
  request,
}) => {
  const ts = Date.now();
  const binderName = `E2E Binder ${ts}`;
  const cardName = `E2E Bulk Card ${ts}`;

  // 1. Create a new binder in /binders
  await page.goto("/binders");
  await page.getByRole("button", { name: /New Binder/i }).click();

  const modal = page.getByRole("dialog", { name: "New Collection" });
  await expect(modal).toBeVisible();
  await modal.locator('input[placeholder*="Modern Binder"]').fill(binderName);
  await modal.locator('input[placeholder*="Optional storage location"]').fill("Top Shelf");
  await modal.getByRole("button", { name: "Create" }).click();

  await expect(page.getByText(binderName).first()).toBeVisible();

  // 2. Seed a card via API so we can test bulk move on /collection
  const createCardRes = await request.post("/api/cards", {
    data: {
      name: cardName,
      category: "mtg",
      setName: "Foundations",
      quantity: 1,
      costBasisCents: 1000,
      marketValueCents: 1500,
    },
  });
  expect(createCardRes.ok()).toBeTruthy();
  const createdCard = (await createCardRes.json()) as { id: string };

  try {
    await page.goto("/collection");
    await page.getByLabel("Search collection").fill(cardName);
    await expect(page.getByText(cardName).first()).toBeVisible();

    // Select card & bulk move to the new binder via Batch Edit dialog
    await page.getByLabel(`Select ${cardName}`).check();
    await expect(page.getByText("1 selected")).toBeVisible();

    await page.getByRole("button", { name: "Batch Edit" }).click();
    const batchDialog = page.getByRole("dialog", { name: /Batch Edit/i });
    await expect(batchDialog).toBeVisible();

    const bulkBinderSelect = batchDialog.getByLabel("Binder / Box");
    const targetOption = bulkBinderSelect.locator("option", { hasText: binderName });
    const targetValue = await targetOption.getAttribute("value");
    expect(targetValue).toBeTruthy();

    await bulkBinderSelect.selectOption(targetValue!);
    await batchDialog.getByRole("button", { name: "Apply Changes" }).click();
    await expect(page.getByText(/Updated 1 card\(s\)\./i)).toBeVisible();

    // Filter by the new binder and confirm the card appears
    await page.getByLabel("Filter by binder").selectOption(targetValue!);
    await expect(page.getByText(cardName).first()).toBeVisible();
  } finally {
    // Cleanup card and binder
    await request.delete(`/api/cards/${createdCard.id}`);
    await page.goto("/binders");
    const deleteBinderBtn = page.getByRole("button", { name: `Delete ${binderName}` });
    if (await deleteBinderBtn.isVisible()) {
      await deleteBinderBtn.click();
      await expect(page.getByText(binderName)).not.toBeVisible();
    }
  }
});
