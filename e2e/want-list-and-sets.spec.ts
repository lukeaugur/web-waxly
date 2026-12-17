import { expect, test } from "@playwright/test";

test("tracks wanted cards separately from owned inventory and navigates binders", async ({
  page,
  request,
}) => {
  const cardName = `E2E Wanted Card ${Date.now()}`;
  const createRes = await request.post("/api/cards", {
    data: {
      category: "mtg",
      name: cardName,
      setName: "Foundations",
      cardNumber: "99",
      status: "wanted",
      marketValueCents: 2500,
    },
  });
  expect(createRes.ok()).toBeTruthy();
  const { card } = (await createRes.json()) as { card: { id: string } };

  try {
    await page.goto("/collection");
    // Wanted cards are excluded from default "All" view
    await expect(page.getByText(cardName)).not.toBeVisible();

    // Selecting "Want List" surfaces the wanted card
    await page.locator("select").nth(2).selectOption("wanted");
    await expect(page.getByText(cardName).first()).toBeVisible();

    // Verify /binders storage locations page renders
    await page.goto("/binders");
    await expect(page.getByRole("button", { name: /New Binder/i })).toBeVisible();
  } finally {
    await request.delete(`/api/cards/${card.id}`);
  }
});
