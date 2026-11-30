import { expect, test } from "@playwright/test";

test("updates and persists liquidation fee preference in /settings", async ({ page }) => {
  await page.goto("/settings");
  await page.getByRole("tab", { name: /Pricing & Fees/i }).click();

  const feeInput = page.getByLabel("Net Liquidation Fee Percent");
  await expect(feeInput).toBeVisible();
  const originalValue = await feeInput.inputValue();

  const testValue = originalValue === "14.50" ? "13.75" : "14.50";

  try {
    await feeInput.fill(testValue);
    await page.getByRole("button", { name: "Save Preferences" }).click();
    await expect(page.getByText(/Preferences saved/i)).toBeVisible();

    await page.reload();
    await page.getByRole("tab", { name: /Pricing & Fees/i }).click();
    await expect(page.getByLabel("Net Liquidation Fee Percent")).toHaveValue(testValue);
  } finally {
    await page.getByLabel("Net Liquidation Fee Percent").fill(originalValue || "13.25");
    await page.getByRole("button", { name: "Save Preferences" }).click();
    await expect(page.getByText(/Preferences saved/i)).toBeVisible();
  }
});
