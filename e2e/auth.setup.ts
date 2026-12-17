import fs from "node:fs";
import path from "node:path";
import { expect, test as setup } from "@playwright/test";

const authFile = path.join(process.cwd(), "playwright/.auth/user.json");
const TEST_EMAIL = "test@waxly.local";
const TEST_PASSWORD = "WaxlyTest123!";
const TEST_NAME = "Test Collector";

setup("authenticate test user", async ({ page }) => {
  fs.mkdirSync(path.dirname(authFile), { recursive: true });

  await page.goto("/");
  await expect(page.getByText("Sign in to your vault")).toBeVisible();

  const signInRes = await page.request.post("/api/auth/sign-in/email", {
    data: { email: TEST_EMAIL, password: TEST_PASSWORD },
  });

  if (!signInRes.ok()) {
    const signUpRes = await page.request.post("/api/auth/sign-up/email", {
      data: { name: TEST_NAME, email: TEST_EMAIL, password: TEST_PASSWORD },
    });
    expect(signUpRes.ok()).toBeTruthy();
  }

  // Ensure the test user has categories configured so the first-run setup gate is satisfied.
  const settingsRes = await page.request.put("/api/settings", {
    data: {
      enabled_categories: JSON.stringify([
        "mtg",
        "pokemon",
        "baseball",
        "basketball",
        "football",
      ]),
    },
  });
  expect(settingsRes.ok()).toBeTruthy();

  await page.reload();
  await expect(page.getByRole("link", { name: "Waxly" })).toBeVisible();
  await page.context().storageState({ path: authFile });
});
