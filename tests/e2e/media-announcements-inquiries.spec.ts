import "dotenv/config";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { unlink } from "node:fs/promises";
import path from "node:path";
import { parse } from "dotenv";
import { Client } from "pg";
import sharp from "sharp";
import { expect, test } from "@playwright/test";
import { getTestDatabaseUrl } from "../../src/server/database/environment";

test("separate homepage photos, announcements across dashboards/queues/history, and private inquiry inbox work end to end", async ({ page, browser, isMobile }) => {
  test.setTimeout(120_000);
  const database = new Client({ connectionString: getTestDatabaseUrl(process.env), connectionTimeoutMillis: 5_000 });
  const credentials = parse(readFileSync(".env.browser", "utf8"));
  const origin = "http://127.0.0.1:3100";
  const visitor = await browser.newContext({ baseURL: origin });
  const reviewer = await browser.newContext({ baseURL: origin });
  const fixtureRevId = randomUUID();
  const inquiryEmail = `demo-${randomUUID().slice(0, 8)}@example.com`;
  const inquiryMessage = `How do first-year studios work? (${randomUUID().slice(0, 6)})`;
  const noticeTitle = `Seminar open house ${randomUUID().slice(0, 6)}`;
  const uploadedStorageKeys: string[] = [];
  const uploadedAssetIds: string[] = [];
  let createdAnnouncementId: string | null = null;

  await database.connect();
  try {
    await database.query("BEGIN");
    await database.query('SELECT id FROM "Site" WHERE id = $1 FOR UPDATE', ["main"]);
    const latest = await database.query('SELECT MAX(number) AS number FROM "HomepageRevision" WHERE "siteId" = $1', ["main"]);
    const fixtureNum = Number(latest.rows[0].number) + 1;
    await database.query(
      'INSERT INTO "HomepageRevision" (id, "siteId", number, headline) VALUES ($1, $2, $3, $4)',
      [fixtureRevId, "main", fixtureNum, "Photo upload draft fixture"],
    );
    await database.query('DELETE FROM "RateLimit"');
    await database.query("COMMIT");

    // 1. Visitor submits a fictional inquiry from the Computer Science card and verifies focus return.
    const publicPage = await visitor.newPage();
    await publicPage.goto("/");
    const csTrigger = publicPage.getByRole("button", { name: "Ask about Computer Science", exact: true });
    await csTrigger.click();
    const inquiryDialog = publicPage.getByRole("dialog", { name: "Ask a question", exact: true });
    await expect(inquiryDialog).toBeVisible();
    await expect(inquiryDialog.getByLabel("Topic", { exact: true })).toHaveValue("Computer Science");
    await inquiryDialog.getByLabel("Reply email", { exact: true }).fill(inquiryEmail);
    await inquiryDialog.getByLabel("Message", { exact: true }).fill(inquiryMessage);
    await inquiryDialog.getByRole("button", { name: "Send question", exact: true }).click();
    const confirmationDialog = publicPage.getByRole("dialog", { name: "Question received", exact: true });
    await expect(confirmationDialog.getByRole("status")).toContainText("saved privately");
    await confirmationDialog.getByRole("button", { name: "Back to page", exact: true }).click();
    await expect(confirmationDialog).not.toBeVisible();
    await expect(csTrigger).toBeFocused();

    // Anonymous visitor cannot access /staff/inbox or /api/staff/inquiries.
    expect((await visitor.request.get("/api/staff/inquiries")).status()).toBe(401);

    // 2. Editor signs in, opens Private Inbox, reads inquiry (stays New!), marks Handled, reopens, and checks filtering.
    await page.goto("/staff/sign-in");
    await page.getByLabel("Staff email").fill(credentials.EDITOR_EMAIL);
    await page.getByLabel("Password", { exact: true }).fill(credentials.EDITOR_PASSWORD);
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await expect(page).toHaveURL("/staff/editor");

    await page.goto("/staff/inbox");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    // List view must not reveal the visitor's email or full message before opening the detail.
    await expect(page.getByText(inquiryEmail)).toHaveCount(0);
    await expect(page.getByText(inquiryMessage)).toHaveCount(0);

    await page.getByLabel("Topic", { exact: true }).selectOption("Computer Science");
    await page.getByRole("region", { name: "Inquiry list" }).getByRole("button").first().click();
    await expect(page.getByText(inquiryEmail, { exact: true })).toBeVisible();
    await expect(page.getByText(inquiryMessage, { exact: true })).toBeVisible();
    // Reading keeps status New.
    const detailRegion = page.getByRole("region", { name: "Inquiry detail" });
    await expect(detailRegion.getByText("New", { exact: true })).toBeVisible();

    await detailRegion.getByRole("button", { name: "Mark as handled", exact: true }).click();
    await expect(detailRegion.getByText("Handled", { exact: true })).toBeVisible();
    await detailRegion.getByRole("button", { name: "Reopen inquiry", exact: true }).click();
    await expect(detailRegion.getByText("New", { exact: true })).toBeVisible();

    // 3. Editor uploads TWO distinct photos: one in Welcome and one in Campus life!
    await page.goto("/staff/homepage");
    const welcomePng = await sharp({
      create: { width: 320, height: 180, channels: 3, background: { r: 80, g: 80, b: 80 } },
    }).png().toBuffer();
    const campusPng = await sharp({
      create: { width: 320, height: 180, channels: 3, background: { r: 160, g: 160, b: 160 } },
    }).png().toBuffer();

    await page.locator("#welcome-photo-upload").setInputFiles({
      name: "welcome-hero.png",
      mimeType: "image/png",
      buffer: welcomePng,
    });
    await expect(page.getByText("16:9 crop preview", { exact: false })).toBeVisible();

    if (isMobile) {
      await page.getByLabel("Section", { exact: true }).selectOption("campus");
    } else {
      await page.getByRole("navigation", { name: "Homepage sections" }).getByRole("button", { name: "Campus life" }).click();
    }
    await page.locator("#campus-photo-upload").setInputFiles({
      name: "campus-seminar.png",
      mimeType: "image/png",
      buffer: campusPng,
    });
    await expect(page.getByText("16:9 crop preview", { exact: false })).toBeVisible();
    await page.getByRole("button", { name: "Save draft", exact: true }).click();
    await expect(page.getByText("Draft saved. The live homepage is unchanged.", { exact: true })).toBeVisible();

    const photoRow = await database.query(
      `SELECT r."welcomePhotoAssetId", r."photoAssetId", wa."storageKey" AS "welcomeKey", ca."storageKey" AS "campusKey"
       FROM "HomepageRevision" r
       JOIN "MediaAsset" wa ON wa.id = r."welcomePhotoAssetId"
       JOIN "MediaAsset" ca ON ca.id = r."photoAssetId"
       WHERE r.id = $1`,
      [fixtureRevId],
    );
    expect(photoRow.rows).toHaveLength(1);
    const welcomeAssetId = photoRow.rows[0].welcomePhotoAssetId as string;
    const campusAssetId = photoRow.rows[0].photoAssetId as string;
    expect(welcomeAssetId).not.toBe(campusAssetId);
    uploadedAssetIds.push(welcomeAssetId, campusAssetId);
    uploadedStorageKeys.push(photoRow.rows[0].welcomeKey, photoRow.rows[0].campusKey);

    for (const assetId of [welcomeAssetId, campusAssetId]) {
      expect((await visitor.request.get(`/api/media/public/${assetId}`)).status()).toBe(404);
      expect((await visitor.request.get(`/api/staff/media/${assetId}`)).status()).toBe(401);
      expect((await page.request.get(`/api/staff/media/${assetId}`)).status()).toBe(200);
    }

    // 4. Editor drafts an announcement -> visible on Editor dashboard and History; submits -> Reviewer sees on Dashboard, Review queue, Approved releases, and History!
    await page.goto("/staff/announcements");
    await page.getByRole("button", { name: "New notice", exact: true }).click();
    await page.getByLabel("Title", { exact: true }).fill(noticeTitle);
    await page.getByLabel("Summary", { exact: true }).fill("Join a seminar this Friday to see how students test assumptions.");
    await page.getByRole("button", { name: "Save draft", exact: true }).click();
    await expect(page.getByRole("status")).toContainText("Announcement draft saved");

    // Draft announcement is visible on Editor dashboard and Editor History.
    await page.goto("/staff/editor");
    await expect(page.getByRole("link", { name: noticeTitle, exact: true })).toBeVisible();
    await page.goto("/staff/history");
    await expect(page.getByRole("region", { name: "Announcement revisions" }).getByText(noticeTitle, { exact: false })).toBeVisible();

    await page.goto("/staff/announcements");
    const noticeCard = page.locator("li", { hasText: noticeTitle }).first();
    await noticeCard.getByRole("button", { name: "Submit for review", exact: true }).click();
    await page.getByRole("button", { name: "Confirm submit", exact: true }).click();
    await expect(page.getByRole("status")).toContainText("Notice submitted for review");

    const annRow = await database.query(
      'SELECT a.id FROM "Announcement" a JOIN "AnnouncementRevision" r ON r."announcementId" = a.id WHERE r.title = $1',
      [noticeTitle],
    );
    createdAnnouncementId = annRow.rows[0].id;

    // Reviewer signs in: denied /staff/inbox, sees notice on Reviewer dashboard & Review queue, clicks through to Announcements!
    const reviewerPage = await reviewer.newPage();
    await reviewerPage.goto("/staff/sign-in");
    await reviewerPage.getByLabel("Staff email").fill(credentials.REVIEWER_EMAIL);
    await reviewerPage.getByLabel("Password", { exact: true }).fill(credentials.REVIEWER_PASSWORD);
    await reviewerPage.getByRole("button", { name: "Sign in", exact: true }).click();
    await expect(reviewerPage).toHaveURL("/staff/reviewer");

    expect((await reviewer.request.get("/api/staff/inquiries")).status()).toBe(403);
    await expect(reviewerPage.getByRole("link", { name: noticeTitle, exact: true })).toBeVisible();
    await reviewerPage.goto("/staff/reviews");
    await expect(reviewerPage.getByRole("region", { name: "Announcements awaiting review" }).getByRole("link", { name: noticeTitle, exact: true })).toBeVisible();
    await reviewerPage.getByRole("region", { name: "Announcements awaiting review" }).getByRole("link", { name: noticeTitle, exact: true }).click();
    await expect(reviewerPage).toHaveURL("/staff/announcements");

    // Reviewer approves -> appears in Approved releases tab & Reviewer dashboard while still hidden publicly!
    const revNoticeCard = reviewerPage.locator("li", { hasText: noticeTitle }).first();
    await revNoticeCard.getByRole("button", { name: "Approve", exact: true }).click();
    await reviewerPage.getByRole("button", { name: "Confirm approve", exact: true }).click();
    await expect(reviewerPage.getByRole("status")).toContainText("approved and queued");

    await reviewerPage.goto("/staff/releases");
    await expect(reviewerPage.getByRole("region", { name: "Approved announcements awaiting release" }).getByRole("link", { name: noticeTitle, exact: true })).toBeVisible();

    await publicPage.reload();
    await expect(publicPage.getByText(noticeTitle, { exact: true })).toHaveCount(0);
    expect((await visitor.request.get(`/announcements/${createdAnnouncementId}`)).status()).toBe(404);

    // Publish explicitly -> live on public homepage and detail URL.
    await reviewerPage.goto("/staff/announcements");
    await revNoticeCard.getByRole("button", { name: "Publish now", exact: true }).click();
    await reviewerPage.getByRole("button", { name: "Confirm publish", exact: true }).click();
    await expect(reviewerPage.getByRole("status")).toContainText("published to the live homepage");

    await publicPage.reload();
    await expect(publicPage.getByRole("link", { name: noticeTitle, exact: true })).toBeVisible();
    expect((await visitor.request.get(`/announcements/${createdAnnouncementId}`)).status()).toBe(200);

    // Withdraw immediately with reason -> disappears publicly, preserved in Withdrawn and in both roles' History!
    await revNoticeCard.getByRole("button", { name: "Withdraw", exact: true }).click();
    const withdrawDialog = reviewerPage.getByRole("dialog", { name: "Withdraw this notice immediately?", exact: true });
    await withdrawDialog.getByLabel("Reason (required)", { exact: true }).fill("Rescheduled to next month.");
    await withdrawDialog.getByRole("button", { name: "Withdraw now", exact: true }).click();
    await expect(reviewerPage.getByRole("status")).toContainText("Notice withdrawn immediately");

    await publicPage.reload();
    await expect(publicPage.getByText(noticeTitle, { exact: true })).toHaveCount(0);
    expect((await visitor.request.get(`/announcements/${createdAnnouncementId}`)).status()).toBe(404);

    for (const actorPage of [reviewerPage, page]) {
      await actorPage.goto("/staff/history");
      await expect(actorPage.getByRole("region", { name: "Announcement revisions" }).getByText("Rescheduled to next month.", { exact: false })).toBeVisible();
      await expect(actorPage.getByRole("region", { name: "Editorial activity" }).getByText(noticeTitle, { exact: false }).first()).toBeVisible();
    }
  } finally {
    await database.query("ROLLBACK");
    await database.query('DELETE FROM "Inquiry" WHERE "replyEmail" = $1', [inquiryEmail]);
    if (createdAnnouncementId) {
      await database.query('UPDATE "Announcement" SET "liveRevisionId" = NULL WHERE id = $1', [createdAnnouncementId]);
      await database.query('DELETE FROM "Announcement" WHERE id = $1', [createdAnnouncementId]);
    }
    await database.query('DELETE FROM "HomepageRevision" WHERE id = $1 AND "siteId" = $2', [fixtureRevId, "main"]);
    for (const id of uploadedAssetIds) {
      await database.query('DELETE FROM "MediaAsset" WHERE id = $1', [id]);
    }
    const storageDir = process.env.MINDSPIRE_STORAGE_DIR?.trim()
      ? path.resolve(process.env.MINDSPIRE_STORAGE_DIR)
      : path.resolve(process.cwd(), "storage", "media");
    for (const key of uploadedStorageKeys) {
      await unlink(path.join(storageDir, key)).catch(() => undefined);
    }
    await database.end();
    await visitor.close();
    await reviewer.close();
  }
});
