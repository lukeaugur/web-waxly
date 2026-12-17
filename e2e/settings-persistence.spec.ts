import { expect, test } from "@playwright/test";

test("updates and persists marketplace preference in /settings", async ({ page }) => {
  await page.goto("/settings");
  await page.getByRole("tab", { name: "Pricing" }).click();

  const platformSelect = page.getByLabel("Preferred Marketplace Filter (The Card API)");
  await expect(platformSelect).toBeVisible();
  const originalValue = await platformSelect.inputValue();

  const testValue = originalValue === "ebay" ? "tcgplayer" : "ebay";

  try {
    await platformSelect.selectOption(testValue);
    await page.getByRole("button", { name: "Save Preferences" }).click();
    await expect(page.getByText(/Preferences saved/i)).toBeVisible();

    await page.reload();
    await page.getByRole("tab", { name: "Pricing" }).click();
    await expect(
      page.getByLabel("Preferred Marketplace Filter (The Card API)")
    ).toHaveValue(testValue);
  } finally {
    await page
      .getByLabel("Preferred Marketplace Filter (The Card API)")
      .selectOption(originalValue || "all");
    await page.getByRole("button", { name: "Save Preferences" }).click();
    await expect(page.getByText(/Preferences saved/i)).toBeVisible();
  }
});
