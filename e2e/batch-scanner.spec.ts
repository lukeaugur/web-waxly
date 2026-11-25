import { expect, test } from "@playwright/test";

// Minimal 1x1 transparent PNG
const TINY_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=",
  "base64"
);

test("uploads a batch photo into Scan Staging Tray, edits name, and commits to vault", async ({
  page,
  request,
}) => {
  // Stub /api/scan/analyze as disabled so it uses fast local flow, and stub tesseract/preprocess
  await page.route("**/api/scan/analyze", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ aiEnabled: false, provider: null }),
    });
  });

  await page.goto("/collection");
  await page.getByRole("button", { name: /Scan Card/i }).click();
  const dialog = page.getByRole("dialog", { name: "Scan Card" });
  await expect(dialog).toBeVisible();

  const fileInput = dialog.locator('input[type="file"]');
  await fileInput.setInputFiles({
    name: "card1.png",
    mimeType: "image/png",
    buffer: TINY_PNG,
  });

  await expect(dialog.getByText("Scan Staging Tray (1)")).toBeVisible({ timeout: 20_000 });

  const editedName = `E2E Staged Card ${Date.now()}`;
  await dialog.getByLabel("Staged card 1 name").fill(editedName);
  await dialog.getByRole("button", { name: "Commit All (1) to Vault" }).click();

  await expect(page.getByText(editedName).first()).toBeVisible({ timeout: 10_000 });

  // Cleanup
  const listRes = await request.get(`/api/cards?q=${encodeURIComponent(editedName)}`);
  const listData = (await listRes.json()) as { cards: Array<{ id: string }> };
  for (const c of listData.cards) {
    await request.delete(`/api/cards/${c.id}`);
  }
});
