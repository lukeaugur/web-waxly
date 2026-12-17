import { expect, test } from "@playwright/test";

test("updates and persists daily sync preference in /settings", async ({ page }) => {
  await page.goto("/settings");
  await page.getByRole("tab", { name: "Pricing" }).click();

  const syncSelect = page.getByLabel("Daily Price Database Sync");
  await expect(syncSelect).toBeVisible();
  const originalValue = await syncSelect.inputValue();

  const testValue = originalValue === "false" ? "true" : "false";

  try {
    await syncSelect.selectOption(testValue);
    await page.getByRole("button", { name: "Save Preferences" }).click();
    await expect(page.getByText(/Preferences saved/i)).toBeVisible();

    await page.reload();
    await page.getByRole("tab", { name: "Pricing" }).click();
    await expect(page.getByLabel("Daily Price Database Sync")).toHaveValue(testValue);
  } finally {
    await page.getByLabel("Daily Price Database Sync").selectOption(originalValue || "true");
    await page.getByRole("button", { name: "Save Preferences" }).click();
    await expect(page.getByText(/Preferences saved/i)).toBeVisible();
  }
});
