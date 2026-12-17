import { expect, test } from "@playwright/test";

test("shows login page when unauthenticated", async ({ browser }) => {
  const ctx = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  const page = await ctx.newPage();
  await page.goto("/");
  await expect(page.getByText("Sign in to your vault")).toBeVisible();
  await expect(page.getByRole("button", { name: /Continue with Google/i })).toBeVisible();
  await ctx.close();
});

test("can add, filter, and delete a card through the UI", async ({ page, request }) => {
  const health = await request.get("/api/health");
  expect(health.ok()).toBeTruthy();

  const cardName = `Playwright Test Card ${Date.now()}`;

  await page.goto("/");
  await expect(page.getByRole("link", { name: "Waxly" })).toBeVisible();

  await page.getByRole("button", { name: "Add Card" }).click();
  const dialog = page.getByRole("dialog", { name: "Add Card" });
  await expect(dialog).toBeVisible();

  await dialog.locator('input[placeholder*="Sheoldred"], input[placeholder*="Ohtani"]').fill(
    cardName
  );
  await dialog.getByRole("button", { name: "Add Card" }).click();

  await page.getByRole("tab", { name: /Recently Updated/i }).click();
  await expect(page.getByText(cardName).first()).toBeVisible();

  await page.getByRole("link", { name: "Collection", exact: true }).click();
  await expect(page).toHaveURL(/\/collection/);
  await expect(page.getByText(cardName).first()).toBeVisible();

  await page.getByRole("button", { name: `Delete ${cardName}` }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete card" }).click();
  await expect(page.getByRole("dialog")).not.toBeVisible();
  await expect(page.getByRole("button", { name: cardName })).not.toBeVisible();
});

test("navigates overview chart ranges, binders, and settings backup", async ({
  page,
  request,
}) => {
  await page.goto("/");
  await expect(page.getByText("Portfolio Value History")).toBeVisible();
  await page.getByRole("button", { name: "All" }).click();
  await expect(page.getByRole("button", { name: "All" })).toHaveAttribute(
    "aria-pressed",
    "true"
  );

  await page.getByRole("link", { name: "Binders & Boxes", exact: true }).click();
  await expect(page).toHaveURL(/\/binders/);
  await expect(page.getByRole("button", { name: /New Binder/i })).toBeVisible();

  await page.getByRole("link", { name: "Data & Sync", exact: true }).click();
  await expect(page).toHaveURL(/\/data/);
  await page.getByRole("tab", { name: /Vault Backup/i }).click();
  await expect(page.getByText("Vault Backup & Restore")).toBeVisible();

  await page.getByRole("link", { name: "Configuration", exact: true }).click();
  await expect(page).toHaveURL(/\/settings/);
  await expect(page.getByRole("tab", { name: "Pricing" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Save Preferences" })).toBeVisible();

  const backupRes = await request.get("/api/backup");
  expect(backupRes.ok()).toBeTruthy();
  const backupJson = (await backupRes.json()) as { version?: number };
  expect(backupJson.version).toBe(1);
});
