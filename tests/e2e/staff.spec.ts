import { readFileSync } from "node:fs";
import { parse } from "dotenv";
import { expect, test } from "@playwright/test";

test("staff navigation respects roles and sign-out closes access", async ({ page, isMobile }, testInfo) => {
  const credentials = parse(readFileSync(".env.browser", "utf8"));
  const email = isMobile ? credentials.REVIEWER_EMAIL : credentials.EDITOR_EMAIL;
  const password = isMobile ? credentials.REVIEWER_PASSWORD : credentials.EDITOR_PASSWORD;
  if (!email || !password) throw new Error("The browser test accounts are not configured.");

  for (const path of ["/staff/editor", "/staff/reviewer", "/staff/homepage", "/staff/reviews", "/staff/releases", "/staff/announcements", "/staff/inbox", "/staff/history", "/staff"]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/staff\/sign-in$/);
  }
  await page.getByLabel("Staff email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();

  const ownPath = isMobile ? "/staff/reviewer" : "/staff/editor";
  const otherPath = isMobile ? "/staff/editor" : "/staff/reviewer";
  await expect(page).toHaveURL(ownPath);
  await expect(page.getByRole("heading", { name: isMobile ? "Reviewer dashboard" : "Editor dashboard" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Live homepage", exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.screenshot({ path: testInfo.outputPath("dashboard.png"), fullPage: true });

  const menu = page.getByRole("dialog", { name: "Staff menu" });
  const menuButton = page.getByRole("button", { name: "Open staff menu" });
  if (isMobile) {
    await expect(menuButton).toHaveAttribute("aria-expanded", "false");
    await menuButton.click();
    await expect(menu).toBeVisible();
    await expect(menuButton).toHaveAttribute("aria-expanded", "true");
    await expect(menu.getByText("Reviewer and publisher", { exact: true })).toBeVisible();
    for (let index = 0; index < 8; index++) {
      await page.keyboard.press("Tab");
      expect(await menu.evaluate(element => element.contains(document.activeElement))).toBe(true);
    }
    await page.screenshot({ path: testInfo.outputPath("mobile-menu.png"), fullPage: true });
    await page.keyboard.press("Escape");
    await expect(menu).not.toBeVisible();
    await expect(menuButton).toBeFocused();
    expect(await page.evaluate(() => document.documentElement.style.overflow)).toBe("");
    const phoneViewport = page.viewportSize();
    if (!phoneViewport) throw new Error("The mobile browser must have a viewport.");
    await menuButton.click();
    await page.setViewportSize({ width: 1280, height: 800 });
    await expect(menu).not.toBeVisible();
    await page.setViewportSize(phoneViewport);
    await expect(menuButton).toHaveAttribute("aria-expanded", "false");
    await menuButton.click();
  } else {
    await expect(menuButton).not.toBeVisible();
    await expect(page.getByRole("main").getByText("Editor", { exact: true })).toBeVisible();
  }

  const navigation = page.getByRole("navigation", { name: "Staff navigation" });
  await expect(navigation.getByRole("link", { name: "Dashboard", exact: true })).toHaveAttribute("aria-current", "page");
  await expect(navigation.getByRole("link", { name: "History", exact: true })).toHaveAttribute("href", "/staff/history");
  if (isMobile) {
    await expect(navigation.getByRole("link", { name: "Review queue", exact: true })).toHaveAttribute("href", "/staff/reviews");
    await expect(navigation.getByRole("link", { name: "Approved releases", exact: true })).toHaveAttribute("href", "/staff/releases");
    await expect(navigation.getByRole("link", { name: "Announcements", exact: true })).toHaveAttribute("href", "/staff/announcements");
    await expect(navigation.getByRole("link", { name: "Inbox", exact: true })).toHaveCount(0);
    await expect(navigation.getByRole("button", { name: "Inbox", exact: true })).toHaveCount(0);
    await menu.getByRole("button", { name: "Close", exact: true }).click();
    await expect(menu).not.toBeVisible();
    await menuButton.click();
  } else {
    await expect(navigation.getByRole("link", { name: "Homepage", exact: true })).toHaveAttribute("href", "/staff/homepage");
    await expect(navigation.getByRole("link", { name: "Announcements", exact: true })).toHaveAttribute("href", "/staff/announcements");
    await expect(navigation.getByRole("link", { name: "Inbox", exact: true })).toHaveAttribute("href", "/staff/inbox");
    await expect(navigation.getByRole("link", { name: "Review queue", exact: true })).toHaveCount(0);
  }
  await page.getByRole("link", { name: "View live site", exact: true }).click();
  await expect(page).toHaveURL("/");
  await page.goto("/staff");
  await expect(page).toHaveURL(ownPath);
  await page.goto(otherPath);
  await expect(page).toHaveURL(ownPath);
  if (isMobile) {
    await page.goto("/staff/homepage");
    await expect(page).toHaveURL(ownPath);
    expect((await page.request.get("/api/staff/homepage/draft")).status()).toBe(403);
    await page.goto("/staff/inbox");
    await expect(page).toHaveURL(ownPath);
    expect((await page.request.get("/api/staff/inquiries")).status()).toBe(403);
  } else {
    for (const restricted of ["/staff/reviews", "/staff/releases"]) {
      await page.goto(restricted);
      await expect(page).toHaveURL(ownPath);
    }
  }
  await page.goto("/staff/sign-in");
  await expect(page).toHaveURL(ownPath);

  if (isMobile) await menuButton.click();
  await page.getByRole("button", { name: "Sign out", exact: true }).click();

  await expect(page).toHaveURL(/\/staff\/sign-in$/);
  const session = await page.request.get("/api/auth/get-session");
  expect(await session.json()).toBeNull();
  await page.goto("/staff");
  await expect(page).toHaveURL(/\/staff\/sign-in$/);
});
