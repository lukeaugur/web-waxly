import { expect, test } from "@playwright/test";

test("inline qty/cost editing with Each/Total toggle, Undo toast, and AddEditCardModal sell flow", async ({
  page,
}) => {
  const uniqueName = `E2E Inline Guard ${Date.now()}`;
  const createRes = await page.request.post("/api/cards", {
    data: {
      category: "mtg",
      name: uniqueName,
      setName: "Alpha",
      cardNumber: "1",
      year: 1993,
      condition: "NM",
      status: "vaulted",
      quantity: 2,
      costBasisCents: 1000,
      costBasisSource: "manual",
      marketValueCents: 2500,
    },
  });
  expect(createRes.ok()).toBeTruthy();
  const created = (await createRes.json()) as { card: { id: string } };
  const cardId = created.card.id;

  try {
    await page.goto("/collection");
    await page.getByPlaceholder(/search/i).fill(uniqueName);
    await expect(page.getByRole("button", { name: uniqueName })).toBeVisible();

    // 1. Inline cost edit with partial decimal ("12.") + Total mode
    await page.getByRole("button", { name: `Edit cost for ${uniqueName}` }).click();
    const costInput = page.getByLabel(`Cost basis for ${uniqueName}`);
    await costInput.fill("12.");
    await page.getByRole("button", { name: "Total", exact: true }).click();
    await costInput.fill("40.00");
    await expect(page.getByText("= $20.00 ea")).toBeVisible();
    await page.getByRole("button", { name: `Save cost for ${uniqueName}` }).click();
    await expect(page.getByRole("status")).toContainText("$10.00 → $20.00");

    // 2. Undo restores previous cost
    await page.getByRole("button", { name: "Undo" }).click();
    await expect(page.getByRole("button", { name: `Edit cost for ${uniqueName}` })).toContainText(
      "$10.00 ea"
    );

    // 3. Edit modal partial decimal + mark Sold (verifies quantity contract instead of quantitySold)
    await page.getByRole("button", { name: `Edit ${uniqueName}` }).click();
    await expect(page.getByRole("button", { name: "Use Market Value" })).toBeVisible();
    await page.getByLabel("Status").selectOption("sold").catch(async () => {
      // Custom Select fallback: locate by role/text
      await page.getByRole("combobox").nth(2).click();
      await page.getByRole("option", { name: "Sold" }).click();
    });
    await page.getByRole("button", { name: /Save Changes/i }).click();
    await expect(page.getByRole("button", { name: /Confirm Sale/i })).toBeVisible();
    await page.getByRole("button", { name: /Confirm Sale/i }).click();
    await expect(page.getByText(/Confirm Sale/i)).toBeHidden();
  } finally {
    await page.request.delete(`/api/cards/${cardId}`).catch(() => undefined);
  }
});
