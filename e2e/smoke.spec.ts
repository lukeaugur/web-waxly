import { expect, test } from "@playwright/test";

test("home page and health endpoint respond cleanly", async ({ page, request }) => {
  const health = await request.get("/api/health");
  expect(health.ok()).toBeTruthy();
  const json = await health.json();
  expect(json.ok).toBe(true);

  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Waxly" })).toBeVisible();
  await expect(page.getByLabel("Portfolio summary")).toBeVisible();
});
