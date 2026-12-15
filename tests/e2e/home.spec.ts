import { expect, test } from "@playwright/test";

test("the homepage loads with the university name", async ({ page }) => {
  const response = await page.goto("/");

  expect(response?.status()).toBe(200);
  await expect(page).toHaveTitle("Mindspire University");
  await expect(
    page.getByRole("heading", { level: 1, name: "Mindspire University" }),
  ).toBeVisible();

  const hasHorizontalOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth,
  );
  expect(hasHorizontalOverflow).toBe(false);
});
