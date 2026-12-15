import "dotenv/config";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { parse } from "dotenv";
import { Client } from "pg";
import { expect, test } from "@playwright/test";
import { getTestDatabaseUrl } from "../../src/server/database/environment";

test("three-role editorial workflow: return B, approve C, publish C, and restore A as a new draft", async ({ page, browser }) => {
  test.setTimeout(90_000);
  const database = new Client({ connectionString: getTestDatabaseUrl(process.env), connectionTimeoutMillis: 5_000 });
  const credentials = parse(readFileSync(".env.browser", "utf8"));
  const origin = "http://127.0.0.1:3100";
  const visitor = await browser.newContext({ baseURL: origin });
  const reviewer = await browser.newContext({ baseURL: origin });
  const fixtureId = randomUUID();
  let originalLiveId = "";
  let createdStartNumber = 0;

  await database.connect();
  try {
    // Capture the original live pointer and start an isolated high-number draft so cleanup restores the exact DB state.
    await database.query("BEGIN");
    await database.query('SELECT id FROM "Site" WHERE id = $1 FOR UPDATE', ["main"]);
    const siteRow = await database.query('SELECT "liveRevisionId" FROM "Site" WHERE id = $1', ["main"]);
    originalLiveId = siteRow.rows[0].liveRevisionId;
    const latest = await database.query('SELECT MAX(number) AS number FROM "HomepageRevision" WHERE "siteId" = $1', ["main"]);
    createdStartNumber = Number(latest.rows[0].number) + 1;
    await database.query(
      'INSERT INTO "HomepageRevision" (id, "siteId", number, headline, "baseRevisionId") VALUES ($1, $2, $3, $4, $5)',
      [fixtureId, "main", createdStartNumber, "Workflow draft B", originalLiveId],
    );
    await database.query('DELETE FROM "RateLimit"');
    await database.query("COMMIT");

    const publicPage = await visitor.newPage();
    await publicPage.goto("/");
    const liveHeadlineA = await publicPage.getByRole("heading", { level: 1 }).innerText();

    // Sign in Editor and submit Proposal B.
    await page.goto("/staff/sign-in");
    await page.getByLabel("Staff email").fill(credentials.EDITOR_EMAIL);
    await page.getByLabel("Password", { exact: true }).fill(credentials.EDITOR_PASSWORD);
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await expect(page).toHaveURL("/staff/editor");

    await page.goto("/staff/homepage");
    await page.getByLabel("Headline", { exact: true }).fill("Proposal B needs review");
    await page.getByRole("button", { name: "Save draft", exact: true }).click();
    await expect(page.getByText("Draft saved. The live homepage is unchanged.", { exact: true })).toBeVisible();
    await page.getByRole("link", { name: "Preview", exact: true }).click();
    await page.getByRole("button", { name: "Submit for review", exact: true }).click();
    await page.getByRole("button", { name: `Submit revision ${createdStartNumber}`, exact: true }).click();
    await expect(page.getByRole("status")).toContainText("Submitted for review");

    // Sign in Reviewer, inspect comparison in Review queue, try empty reason, then return B with feedback.
    const reviewerPage = await reviewer.newPage();
    await reviewerPage.goto("/staff/sign-in");
    await reviewerPage.getByLabel("Staff email").fill(credentials.REVIEWER_EMAIL);
    await reviewerPage.getByLabel("Password", { exact: true }).fill(credentials.REVIEWER_PASSWORD);
    await reviewerPage.getByRole("button", { name: "Sign in", exact: true }).click();
    await expect(reviewerPage).toHaveURL("/staff/reviewer");

    await reviewerPage.goto("/staff/reviews");
    await expect(reviewerPage.getByText("Proposal B needs review", { exact: true })).toBeVisible();
    await reviewerPage.getByRole("button", { name: "Request changes", exact: true }).click();
    const reviewDialog = reviewerPage.getByRole("dialog", { name: "Request changes", exact: true });
    await reviewDialog.getByRole("button", { name: "Send change request", exact: true }).click();
    await expect(reviewDialog.getByRole("alert")).toContainText("Enter a reason");
    await reviewDialog.getByLabel("Reason (required)", { exact: true }).fill("Please make the question sharper.");
    await reviewDialog.getByRole("button", { name: "Send change request", exact: true }).click();
    await expect(reviewerPage.getByRole("status")).toContainText("Changes requested");

    // Public page still shows A.
    await publicPage.reload();
    await expect(publicPage.getByRole("heading", { level: 1 })).toHaveText(liveHeadlineA);

    // Editor sees feedback on Homepage, starts revised draft C, edits and submits C.
    await page.goto("/staff/homepage");
    await expect(page.getByText("Please make the question sharper.", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Start revised draft", exact: true }).click();
    const revC = createdStartNumber + 1;
    await expect(page.getByText(`Revision ${revC} · Version 1`, { exact: true })).toBeVisible();
    await page.getByLabel("Headline", { exact: true }).fill("How would you test that assumption?");
    await page.getByRole("button", { name: "Save draft", exact: true }).click();
    await expect(page.getByText("Draft saved. The live homepage is unchanged.", { exact: true })).toBeVisible();
    await page.getByRole("link", { name: "Preview", exact: true }).click();
    await page.getByRole("button", { name: "Submit for review", exact: true }).click();
    await page.getByRole("button", { name: `Submit revision ${revC}`, exact: true }).click();
    await expect(page.getByRole("status")).toContainText("Submitted for review");

    // Reviewer approves C; visitor STILL sees A!
    await reviewerPage.goto("/staff/reviews");
    await expect(reviewerPage.getByText("How would you test that assumption?", { exact: true })).toBeVisible();
    await reviewerPage.getByRole("button", { name: "Approve revision", exact: true }).click();
    await reviewerPage.getByRole("button", { name: `Confirm approve revision ${revC}`, exact: true }).click();
    await expect(reviewerPage.getByRole("status")).toContainText("approved and queued for release");

    await publicPage.reload();
    await expect(publicPage.getByRole("heading", { level: 1 })).toHaveText(liveHeadlineA);

    // Reviewer opens Approved releases and explicitly publishes C.
    await reviewerPage.goto("/staff/releases");
    await expect(
      reviewerPage.getByRole("region", { name: "Approved revision ready for release" }).getByText("How would you test that assumption?", { exact: true }),
    ).toBeVisible();
    await reviewerPage.getByRole("button", { name: "Publish now", exact: true }).click();
    await reviewerPage.getByRole("button", { name: `Confirm publish revision ${revC}`, exact: true }).click();
    await expect(reviewerPage.getByRole("status")).toContainText("published and live");

    // Visitor now sees C!
    await publicPage.reload();
    await expect(publicPage.getByRole("heading", { level: 1 })).toHaveText("How would you test that assumption?");

    // Reviewer opens History and sees no Restore button.
    await reviewerPage.goto("/staff/history");
    await expect(reviewerPage.getByRole("heading", { name: "History", exact: true })).toBeVisible();
    await expect(reviewerPage.getByRole("button", { name: "Restore as draft", exact: true })).toHaveCount(0);

    // Editor opens History, restores Revision 1 (A) as a new draft; C remains live!
    await page.goto("/staff/history");
    const rev1Item = page.locator("li", { hasText: "Revision 1" }).first();
    await rev1Item.getByRole("button", { name: "Restore as draft", exact: true }).click();
    await page.getByRole("button", { name: "Confirm restore revision 1", exact: true }).click();
    await expect(page).toHaveURL("/staff/homepage");
    await expect(page.getByLabel("Headline", { exact: true })).toHaveValue(liveHeadlineA);
    await expect(page.getByText("Restored from Revision 1", { exact: true })).toBeVisible();

    // Public page STILL shows C!
    await publicPage.reload();
    await expect(publicPage.getByRole("heading", { level: 1 })).toHaveText("How would you test that assumption?");
  } finally {
    await database.query("ROLLBACK");
    if (originalLiveId) {
      await database.query('UPDATE "Site" SET "liveRevisionId" = $1 WHERE id = $2', [originalLiveId, "main"]);
    }
    if (createdStartNumber > 0) {
      await database.query('DELETE FROM "HomepageRevision" WHERE "siteId" = $1 AND number >= $2', ["main", createdStartNumber]);
    }
    await database.end();
    await visitor.close();
    await reviewer.close();
  }
});
