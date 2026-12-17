import { expect, test } from "@playwright/test";

test("navigates /transactions ledger and opens Find Image picker in card drawer", async ({
  page,
  request,
}) => {
  const cardName = `E2E Image & Tx Card ${Date.now()}`;
  const createRes = await request.post("/api/cards", {
    data: {
      name: cardName,
      category: "mtg",
      setName: "Foundations",
      cardNumber: "1",
      quantity: 1,
      costBasisCents: 1200,
      marketValueCents: 1800,
    },
  });
  expect(createRes.ok()).toBeTruthy();
  const created = (await createRes.json()) as { id: string };

  try {
    // 1. Verify /transactions renders Purchases & Sales tabs and lists the new purchase
    await page.goto("/transactions");
    await expect(page.getByRole("heading", { name: "Transactions" })).toBeVisible();
    await expect(page.getByText(cardName).first()).toBeVisible();

    // 2. Open CardDetailDrawer from /collection and launch Find Image picker
    await page.goto("/collection");
    await page.getByLabel("Search collection").fill(cardName);
    await page.getByRole("button", { name: cardName }).first().click();

    await expect(page.getByRole("button", { name: "Find Image" })).toBeVisible();
    await page.getByRole("button", { name: "Find Image" }).click();
    await expect(page.getByText(/Tier 1/i).or(page.getByText(/Searching/i)).first()).toBeVisible();
  } finally {
    await request.delete(`/api/cards/${created.id}`);
  }
});
