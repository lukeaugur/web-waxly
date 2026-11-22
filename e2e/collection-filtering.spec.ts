import { expect, test } from "@playwright/test";

test("filters collection by search/status and persists card edits", async ({ page, request }) => {
  const ts = Date.now();
  const tradeCardName = `E2E Trade Card ${ts}`;
  const vaultedCardName = `E2E Vault Card ${ts}`;

  const res1 = await request.post("/api/cards", {
    data: {
      name: tradeCardName,
      category: "mtg",
      setName: "Alpha",
      quantity: 1,
      status: "for_trade",
      costBasisCents: 2000,
      marketValueCents: 3000,
    },
  });
  expect(res1.ok()).toBeTruthy();
  const card1 = (await res1.json()) as { id: string };

  const res2 = await request.post("/api/cards", {
    data: {
      name: vaultedCardName,
      category: "pokemon",
      setName: "Base Set",
      quantity: 2,
      status: "vaulted",
      costBasisCents: 5000,
      marketValueCents: 6500,
    },
  });
  expect(res2.ok()).toBeTruthy();
  const card2 = (await res2.json()) as { id: string };

  try {
    await page.goto("/collection");

    // Search filters down to the matching card
    await page.getByLabel("Search collection").fill(`E2E`);
    await expect(page.getByText(tradeCardName).first()).toBeVisible();
    await expect(page.getByText(vaultedCardName).first()).toBeVisible();

    // Status filter isolates for_trade vs vaulted
    await page.getByLabel("Filter by status").selectOption("for_trade");
    await expect(page.getByText(tradeCardName).first()).toBeVisible();
    await expect(page.getByText(vaultedCardName)).not.toBeVisible();

    // Edit the trade card and verify persistence across reload
    await page.getByRole("button", { name: `Edit ${tradeCardName}` }).click();
    const editDialog = page.getByRole("dialog", { name: "Edit Card" });
    await expect(editDialog).toBeVisible();

    const updatedName = `${tradeCardName} Edited`;
    await editDialog
      .locator('input[placeholder*="Sheoldred"], input[placeholder*="Ohtani"]')
      .fill(updatedName);
    await editDialog.getByRole("button", { name: "Save Changes" }).click();

    await expect(page.getByText(updatedName).first()).toBeVisible();

    await page.reload();
    await page.getByLabel("Search collection").fill(updatedName);
    await expect(page.getByText(updatedName).first()).toBeVisible();
  } finally {
    await request.delete(`/api/cards/${card1.id}`);
    await request.delete(`/api/cards/${card2.id}`);
  }
});
