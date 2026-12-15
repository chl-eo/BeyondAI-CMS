import "dotenv/config";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { parse } from "dotenv";
import { Client } from "pg";
import { expect, test } from "@playwright/test";
import { getTestDatabaseUrl } from "../../src/server/database/environment";

test("private preview submits the exact saved version and locks it without publishing", async ({ page, browser }, testInfo) => {
  test.setTimeout(60_000);
  const database = new Client({ connectionString: getTestDatabaseUrl(process.env), connectionTimeoutMillis: 5_000 });
  const fixtureId = randomUUID();
  const credentials = parse(readFileSync(".env.browser", "utf8"));
  const origin = "http://127.0.0.1:3100";
  const visitor = await browser.newContext({ baseURL: origin });
  const reviewer = await browser.newContext({ baseURL: origin });
  const otherEditor = await page.context().newPage();

  await database.connect();
  try {
    // This test owns one new revision. Cleanup removes only that revision and its events.
    await database.query("BEGIN");
    await database.query('SELECT id FROM "Site" WHERE id = $1 FOR UPDATE', ["main"]);
    const latest = await database.query('SELECT MAX(number) AS number FROM "HomepageRevision" WHERE "siteId" = $1', ["main"]);
    const number = Number(latest.rows[0].number) + 1;
    await database.query('INSERT INTO "HomepageRevision" (id, "siteId", number, headline) VALUES ($1, $2, $3, $4)', [fixtureId, "main", number, "An isolated preview draft"]);
    await database.query("COMMIT");

    const publicPage = await visitor.newPage();
    await publicPage.goto("/");
    const liveHeadline = await publicPage.getByRole("heading", { level: 1 }).innerText();
    await page.goto("/staff/sign-in");
    await page.getByLabel("Staff email").fill(credentials.EDITOR_EMAIL);
    await page.getByLabel("Password", { exact: true }).fill(credentials.EDITOR_PASSWORD);
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await expect(page).toHaveURL("/staff/editor");
    await page.goto("/staff/homepage");
    await page.getByLabel("Headline", { exact: true }).fill("How do you test the next step?");
    await expect(page.getByRole("button", { name: "Preview", exact: true })).toBeDisabled();
    await page.getByRole("button", { name: "Save draft", exact: true }).click();
    const previewLink = page.getByRole("link", { name: "Preview", exact: true });
    await expect(previewLink).toHaveAttribute("href", `/staff/homepage/preview/${fixtureId}?version=2`);
    await otherEditor.goto("/staff/homepage");
    const previewUrl = (await previewLink.getAttribute("href"))!;
    const response = await page.goto(previewUrl);
    expect(response?.headers()["cache-control"]).toContain("no-store");
    expect(response?.headers()["cache-control"]).toContain("private");
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
    const frame = page.frameLocator('iframe[title="Homepage preview"]');
    await expect(frame.getByRole("heading", { level: 1 })).toHaveText("How do you test the next step?");
    expect(await frame.locator("html").evaluate(() => window.innerWidth)).toBe(1280);
    await page.getByRole("button", { name: "Mobile", exact: true }).click();
    expect(await frame.locator("html").evaluate(() => window.innerWidth)).toBe(390);
    await page.getByRole("button", { name: /^Live / }).click();
    await expect(frame.getByRole("heading", { level: 1 })).toHaveText(liveHeadline);
    await page.getByRole("button", { name: `Saved ${number}`, exact: true }).click();
    await expect(frame.getByRole("heading", { level: 1 })).toHaveText("How do you test the next step?");
    const comparison = page.getByRole("region", { name: "Headline comparison", exact: true });
    await expect(comparison).toContainText(liveHeadline);
    await expect(comparison).toContainText("How do you test the next step?");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

    for (const path of [previewUrl, `/staff/homepage/preview/${fixtureId}/content?version=2`]) {
      const denied = await visitor.request.get(path, { maxRedirects: 0 });
      expect([303, 307]).toContain(denied.status());
      expect(await denied.text()).not.toContain("How do you test the next step?");
    }
    const privateApi = `/api/staff/homepage/preview/${fixtureId}?version=2`;
    const denied = await visitor.request.get(privateApi);
    expect(denied.status()).toBe(401);
    expect(denied.headers()["cache-control"]).toContain("no-store");
    expect(await denied.text()).not.toContain("How do you test the next step?");

    const reviewerPage = await reviewer.newPage();
    await reviewerPage.goto("/staff/sign-in");
    await reviewerPage.getByLabel("Staff email").fill(credentials.REVIEWER_EMAIL);
    await reviewerPage.getByLabel("Password", { exact: true }).fill(credentials.REVIEWER_PASSWORD);
    await reviewerPage.getByRole("button", { name: "Sign in", exact: true }).click();
    await expect(reviewerPage).toHaveURL("/staff/reviewer");
    await reviewerPage.goto(previewUrl);
    await expect(reviewerPage.frameLocator('iframe[title="Homepage preview"]').getByRole("heading", { level: 1 })).toHaveText("How do you test the next step?");
    await expect(reviewerPage.getByRole("button", { name: "Submit for review", exact: true })).toHaveCount(0);
    expect((await reviewer.request.post("/api/staff/homepage/submit", {
      headers: { origin }, data: { revisionId: fixtureId, version: 2, confirmed: true },
    })).status()).toBe(403);

    const open = page.getByRole("button", { name: "Submit for review", exact: true });
    const dialog = page.getByRole("dialog", { name: "Submit for review?", exact: true });
    await open.click();
    await expect(dialog).toBeVisible();
    for (let count = 0; count < 4; count++) {
      await page.keyboard.press("Tab");
      expect(await dialog.evaluate(element => element.contains(document.activeElement))).toBe(true);
    }
    await page.keyboard.press("Escape");
    await expect(dialog).not.toBeVisible();
    await expect(open).toBeFocused();
    await open.click();
    await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
    expect((await database.query('SELECT status FROM "HomepageRevision" WHERE id = $1', [fixtureId])).rows[0].status).toBe("DRAFT");

    await open.click();
    await otherEditor.getByLabel("Headline", { exact: true }).fill("A newer saved question");
    await otherEditor.getByRole("button", { name: "Save draft", exact: true }).click();
    await expect(otherEditor.getByRole("link", { name: "Preview", exact: true })).toHaveAttribute("href", `/staff/homepage/preview/${fixtureId}?version=3`);
    await dialog.getByRole("button", { name: `Submit revision ${number}`, exact: true }).click();
    await expect(page.getByRole("status")).toContainText("out of date");
    expect((await page.request.get(privateApi)).status()).toBe(404);
    expect((await database.query('SELECT COUNT(*)::int AS count FROM "HomepageEvent" WHERE "revisionId" = $1', [fixtureId])).rows[0].count).toBe(0);
    await page.reload();
    await expect(page.getByRole("heading", { name: "Preview unavailable", exact: true })).toBeVisible();

    await page.goto("/staff/homepage");
    await page.getByRole("link", { name: "Preview", exact: true }).click();
    await expect(frame.getByRole("heading", { level: 1 })).toHaveText("A newer saved question");
    await page.screenshot({ path: testInfo.outputPath("private-preview.png"), fullPage: true });
    await open.click();
    await page.screenshot({ path: testInfo.outputPath("submit-confirmation.png"), fullPage: true });

    let forwardedStatus = 0;
    await page.route("**/api/staff/homepage/submit", async route => {
      const forwarded = await route.fetch();
      forwardedStatus = forwarded.status();
      await route.abort();
    });
    await dialog.getByRole("button", { name: `Submit revision ${number}`, exact: true }).click();
    await expect(dialog.getByRole("alert")).toContainText("Retry to check its status");
    expect(forwardedStatus).toBe(200);
    await page.unroute("**/api/staff/homepage/submit");
    await dialog.getByRole("button", { name: `Submit revision ${number}`, exact: true }).click();
    await expect(dialog).not.toBeVisible();
    await expect(page.getByRole("status")).toContainText("Submitted for review");
    const events = await database.query('SELECT "actorName", "revisionVersion", "createdAt" FROM "HomepageEvent" WHERE "revisionId" = $1', [fixtureId]);
    expect(events.rows).toHaveLength(1);
    expect(events.rows[0]).toMatchObject({ actorName: "Test Editor", revisionVersion: 3 });
    await page.getByRole("link", { name: "Back to editor", exact: true }).click();
    await expect(page.getByRole("region", { name: "Submitted homepage", exact: true })).toContainText("In review");
    await expect(page.getByLabel("Headline", { exact: true })).toHaveCount(0);

    await otherEditor.getByLabel("Headline", { exact: true }).fill("An edit after submission");
    await otherEditor.getByRole("button", { name: "Save draft", exact: true }).click();
    await expect(otherEditor.getByRole("region", { name: "Draft conflict", exact: true })).toContainText("no longer editable");
    await expect(otherEditor.getByLabel("Headline", { exact: true })).toHaveValue("An edit after submission");
    await reviewerPage.goto("/staff/reviewer");
    await expect(reviewerPage.getByRole("region", { name: "Submitted homepage", exact: true })).toContainText(`Revision ${number}`);
    await publicPage.reload();
    await expect(publicPage.getByRole("heading", { level: 1 })).toHaveText(liveHeadline);
    await page.request.post("/api/auth/sign-out", { headers: { origin }, data: {} });
    await page.goto(`/staff/homepage/preview/${fixtureId}?version=3`);
    await expect(page).toHaveURL("/staff/sign-in");
  } finally {
    await database.query("ROLLBACK");
    await database.query('DELETE FROM "HomepageRevision" WHERE id = $1 AND "siteId" = $2', [fixtureId, "main"]);
    await database.end();
    await otherEditor.close();
    await visitor.close();
    await reviewer.close();
  }
});
