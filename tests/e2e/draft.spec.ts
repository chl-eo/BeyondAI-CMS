import { readFileSync } from "node:fs";
import { parse } from "dotenv";
import { expect, test } from "@playwright/test";

test("headline drafts persist, stay private and recover from a competing tab", async ({ page, browser, isMobile }, testInfo) => {
  const credentials = parse(readFileSync(".env.browser", "utf8"));
  await page.goto("/staff/sign-in");
  await page.getByLabel("Staff email").fill(credentials.EDITOR_EMAIL);
  await page.getByLabel("Password", { exact: true }).fill(credentials.EDITOR_PASSWORD);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL("/staff/editor");
  if (isMobile) await page.getByRole("button", { name: "Open staff menu" }).click();
  await page.getByRole("navigation", { name: "Staff navigation" }).getByRole("link", { name: "Homepage", exact: true }).click();
  await expect(page).toHaveURL("/staff/homepage");
  await expect(page.getByRole("heading", { level: 1, name: "Homepage", exact: true })).toBeVisible();
  const field = page.getByLabel("Headline", { exact: true });
  const original = await field.inputValue();
  const visitor = await browser.newContext({ baseURL: "http://127.0.0.1:3100" });
  const second = await page.context().newPage();

  try {
    const publicPage = await visitor.newPage();
    await publicPage.goto("/");
    const published = await publicPage.getByRole("heading", { level: 1 }).innerText();
    const privateRead = await visitor.request.get("/api/staff/homepage/draft");
    expect(privateRead.status()).toBe(401);
    expect(privateRead.headers()["cache-control"]).toContain("no-store");
    await second.goto("/staff/homepage");

    await field.fill(" ");
    await page.getByRole("button", { name: "Save draft", exact: true }).click();
    await expect(page.getByRole("main").getByRole("alert")).toContainText("Enter a headline.");
    await field.fill("a".repeat(101));
    await page.getByRole("button", { name: "Save draft", exact: true }).click();
    await expect(page.getByRole("main").getByRole("alert")).toContainText("100 characters");

    const firstHeadline = "A different question for students";
    await field.fill("  " + firstHeadline + "  ");
    await expect(page.getByText("Unsaved changes", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Save draft", exact: true }).click();
    await expect(field).toHaveValue(firstHeadline);
    await expect(page.getByRole("button", { name: "Save draft", exact: true })).toBeDisabled();
    await page.reload();
    await expect(field).toHaveValue(firstHeadline);
    await publicPage.reload();
    await expect(publicPage.getByRole("heading", { level: 1 })).toHaveText(published);
    expect(await publicPage.content()).not.toContain(firstHeadline);

    const secondField = second.getByLabel("Headline", { exact: true });
    const secondHeadline = "My reasoning from another tab";
    await secondField.fill(secondHeadline);
    await second.getByRole("button", { name: "Save draft", exact: true }).click();
    const conflict = second.getByRole("region", { name: "Draft conflict" });
    await expect(conflict).toBeVisible();
    await expect(conflict.getByText(firstHeadline, { exact: true })).toBeVisible();
    await expect(secondField).toHaveValue(secondHeadline);
    await expect(second.getByRole("button", { name: "Save draft", exact: true })).toBeDisabled();
    await second.screenshot({ path: testInfo.outputPath("headline-conflict.png"), fullPage: true });
    await second.getByRole("button", { name: "Keep my edit", exact: true }).click();
    const unchanged = await page.request.get("/api/staff/homepage/draft");
    expect((await unchanged.json()).draft.headline).toBe(firstHeadline);
    await second.getByRole("button", { name: "Save draft", exact: true }).click();
    await expect(second.getByText("Draft saved. The live homepage is unchanged.", { exact: true })).toBeVisible();

    await field.fill("My older tab still has a change");
    await page.getByRole("button", { name: "Save draft", exact: true }).click();
    await page.getByRole("button", { name: "Use saved headline", exact: true }).click();
    await expect(field).toHaveValue(secondHeadline);
    await expect(page.getByRole("button", { name: "Save draft", exact: true })).toBeDisabled();

    await page.route("**/api/staff/homepage/draft", route => route.abort());
    await field.fill("Keep my text when the connection fails");
    await page.getByRole("button", { name: "Save draft", exact: true }).click();
    await expect(page.getByText("Could not save the draft. Your text is still here. Please try again.", { exact: true })).toBeVisible();
    await expect(field).toHaveValue("Keep my text when the connection fails");
    await page.unroute("**/api/staff/homepage/draft");
    await page.getByRole("button", { name: "Save draft", exact: true }).click();
    await expect(page.getByText("Draft saved. The live homepage is unchanged.", { exact: true })).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath("headline-editor.png"), fullPage: true });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await publicPage.reload();
    await expect(publicPage.getByRole("heading", { level: 1 })).toHaveText(published);
  } finally {
    // Keep repeat runs predictable without resetting existing test records or the live revision.
    const currentResponse = await page.request.get("/api/staff/homepage/draft");
    if (currentResponse.ok()) {
      const { draft } = await currentResponse.json();
      const restored = await page.request.post("/api/staff/homepage/draft", {
        headers: { origin: "http://127.0.0.1:3100" },
        data: { revisionId: draft.id, version: draft.version, headline: original },
      });
      expect(restored.status()).toBe(200);
    }
    await second.close();
    await visitor.close();
  }
});
