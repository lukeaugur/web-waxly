import { expect, test } from "@playwright/test";

test("net-of-fees sale soft-archives card and ticker endpoint responds", async ({
  page,
  request,
}) => {
  const tickerRes = await request.get("/api/portfolio/ticker");
  expect(tickerRes.ok()).toBeTruthy();
  const tickerJson = (await tickerRes.json()) as { items?: unknown[] };
  expect(Array.isArray(tickerJson.items)).toBe(true);

  const uniqueName = `E2E Sale Card ${Date.now()}`;
  const createRes = await request.post("/api/cards", {
    data: {
      category: "mtg",
      name: uniqueName,
      setName: "Alpha",
      quantity: 1,
      costBasisCents: 1000,
      marketValueCents: 2500,
    },
  });
  expect(createRes.status()).toBe(201);
  const { card } = (await createRes.json()) as { card: { id: string } };

  await page.goto("/collection");
  await page.getByRole("button", { name: uniqueName, exact: true }).click();

  const drawer = page.getByRole("dialog", { name: `Card details for ${uniqueName}` });
  await expect(drawer).toBeVisible();

  await drawer.getByRole("button", { name: "Log Sale" }).click();
  await drawer.getByRole("button", { name: /Confirm Sale/i }).click();

  // Soft-archived card should disappear from default active inventory
  await expect(page.getByRole("button", { name: uniqueName, exact: true })).not.toBeVisible();

  // Clean up sale and archived card
  const salesRes = await request.get("/api/sales");
  const salesData = (await salesRes.json()) as { sales: Array<{ id: string; cardId: string | null }> };
  for (const s of salesData.sales) {
    if (s.cardId === card.id) {
      await request.delete(`/api/sales/${s.id}`);
    }
  }
  await request.delete(`/api/cards/${card.id}`);
});
