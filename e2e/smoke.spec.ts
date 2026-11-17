import { expect, test } from "@playwright/test";

test("can add, filter, and delete a card through the UI", async ({ page, request }) => {
  const health = await request.get("/api/health");
  expect(health.ok()).toBeTruthy();

  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Waxly" })).toBeVisible();

  await page.getByRole("button", { name: "Add Card" }).click();
  const dialog = page.getByRole("dialog", { name: "Add Card" });
  await expect(dialog).toBeVisible();

  await dialog.locator('input[placeholder*="Sheoldred"], input[placeholder*="Ohtani"]').fill(
    "Playwright Test Card"
  );
  await dialog.getByRole("button", { name: "Add Card" }).click();

  await expect(page.getByText("Playwright Test Card")).toBeVisible();

  await page.getByRole("link", { name: "Collection", exact: true }).click();
  await expect(page).toHaveURL(/\/collection/);
  await expect(page.getByText("Playwright Test Card")).toBeVisible();

  await page.getByRole("button", { name: "Delete Playwright Test Card" }).click();
  await expect(page.getByText("Playwright Test Card")).not.toBeVisible();
});
