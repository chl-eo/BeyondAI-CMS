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

test("editor adds homepage program course, formats rich announcement with image, and hits 5-live cap popup", async ({ page, browser, isMobile }) => {
  test.setTimeout(120_000);
  const database = new Client({ connectionString: getTestDatabaseUrl(process.env), connectionTimeoutMillis: 5_000 });
  const credentials = parse(readFileSync(".env.browser", "utf8"));
  const origin = "http://127.0.0.1:3100";
  const visitor = await browser.newContext({ baseURL: origin });
  const reviewer = await browser.newContext({ baseURL: origin });
  const suffix = randomUUID().slice(0, 6);
  const courseTitle = `Data Science ${suffix}`;
  const noticeTitle = `Rich Campus Forum ${suffix}`;
  const seededNoticeIds: string[] = [];
  let createdRichNoticeId: string | null = null;
  let originalLiveRevId: string | null = null;
  let fixtureRevId: string | null = null;
  let revertedDraftId: string | null = null;
  const uploadedAssetIds: string[] = [];
  const uploadedStorageKeys: string[] = [];

  await database.connect();
  try {
    const siteRow = await database.query('SELECT "liveRevisionId" FROM "Site" WHERE id = $1', ["main"]);
    originalLiveRevId = siteRow.rows[0]?.liveRevisionId ?? null;

    await database.query("BEGIN");
    await database.query('SELECT id FROM "Site" WHERE id = $1 FOR UPDATE', ["main"]);
    const latest = await database.query('SELECT MAX(number) AS number FROM "HomepageRevision" WHERE "siteId" = $1', ["main"]);
    const fixtureNum = Number(latest.rows[0].number) + 1;
    fixtureRevId = randomUUID();
    await database.query(
      'INSERT INTO "HomepageRevision" (id, "siteId", number, headline) VALUES ($1, $2, $3, $4)',
      [fixtureRevId, "main", fixtureNum, "How did you arrive at that conclusion?"],
    );
    await database.query('DELETE FROM "RateLimit"');
    await database.query("COMMIT");

    // 1. Editor signs in and adds a new program course in Homepage -> Programs.
    await page.goto("/staff/sign-in");
    await page.getByLabel("Staff email").fill(credentials.EDITOR_EMAIL);
    await page.getByLabel("Password", { exact: true }).fill(credentials.EDITOR_PASSWORD);
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await expect(page).toHaveURL("/staff/editor");

    await page.goto("/staff/homepage");
    if (isMobile) {
      await page.getByLabel("Section", { exact: true }).selectOption("programs");
    } else {
      await page.getByRole("navigation", { name: "Homepage sections" }).getByRole("button", { name: "Programs" }).click();
    }

    await page.getByRole("button", { name: "+ Add program course", exact: true }).click();
    await page.getByLabel("Program title", { exact: true }).fill(courseTitle);
    await page.getByLabel("Degree & focus label", { exact: true }).fill("B.S. · Statistical modeling");
    await page.getByLabel("Course description", { exact: true }).fill("Test real data assumptions and build reproducible models.");
    await page.getByRole("button", { name: "Save draft", exact: true }).click();
    await expect(page.getByText("Draft saved. The live homepage is unchanged.", { exact: true })).toBeVisible();

    await page.getByRole("link", { name: "Preview", exact: true }).click();
    await page.getByRole("button", { name: "Submit for review", exact: true }).click();
    await page.getByRole("button", { name: /^Submit revision /i }).click();
    await expect(page.getByText(/submitted for review/i)).toBeVisible();

    // 2. Reviewer inspects the new program course in Review queue, approves, and publishes.
    const reviewerPage = await reviewer.newPage();
    await reviewerPage.goto("/staff/sign-in");
    await reviewerPage.getByLabel("Staff email").fill(credentials.REVIEWER_EMAIL);
    await reviewerPage.getByLabel("Password", { exact: true }).fill(credentials.REVIEWER_PASSWORD);
    await reviewerPage.getByRole("button", { name: "Sign in", exact: true }).click();
    await expect(reviewerPage).toHaveURL("/staff/reviewer");

    await reviewerPage.goto("/staff/reviews");
    await expect(reviewerPage.getByText(`Added program course: ${courseTitle}`, { exact: true })).toBeVisible();
    await reviewerPage.getByRole("button", { name: "Approve revision", exact: true }).click();
    await reviewerPage.getByRole("button", { name: /Confirm approve revision/i }).click();
    await expect(reviewerPage.getByRole("status")).toContainText("approved and queued for release");

    await reviewerPage.goto("/staff/releases");
    await reviewerPage.getByRole("button", { name: "Publish now", exact: true }).click();
    await reviewerPage.getByRole("button", { name: /Confirm publish revision/i }).click();
    await expect(reviewerPage.getByRole("status")).toContainText("now published and live");

    // Public homepage displays the newly published program course and wires inquiry dialog.
    const publicPage = await visitor.newPage();
    await publicPage.goto("/");
    await expect(publicPage.getByRole("heading", { level: 3, name: courseTitle, exact: true })).toBeVisible();
    const askCourseButton = publicPage.getByRole("button", { name: `Ask about ${courseTitle}`, exact: true });
    await askCourseButton.click();
    await expect(publicPage.getByLabel("Topic", { exact: true })).toHaveValue(courseTitle);
    await publicPage.keyboard.press("Escape");

    // 3. Editor creates an announcement with formatted Full information + uploaded image.
    await page.goto("/staff/announcements");
    await page.getByRole("button", { name: "New notice", exact: true }).click();
    await page.getByLabel("Title", { exact: true }).fill(noticeTitle);
    await page.getByLabel("Summary", { exact: true }).fill("Short summary shown on homepage cards.");

    const richBox = page.getByRole("textbox", { name: "Full information", exact: true });
    await richBox.click();
    await page.getByRole("button", { name: "Heading 2", exact: true }).click();
    await page.keyboard.type("Event Schedule");
    await page.keyboard.press("Enter");
    await page.keyboard.type("Bring your lab notes for open seminar critique.");

    const noticePng = await sharp({
      create: { width: 240, height: 160, channels: 3, background: { r: 29, g: 108, b: 224 } },
    }).png().toBuffer();
    await page.locator('input[type="file"][accept="image/jpeg,image/png,image/webp"]').setInputFiles({
      name: "forum-banner.png",
      mimeType: "image/png",
      buffer: noticePng,
    });
    await expect(richBox.locator("img")).toBeVisible();

    await page.getByRole("button", { name: "Save draft", exact: true }).click();
    await expect(page.getByRole("status")).toContainText("Announcement draft saved");

    const noticeRow = await database.query(
      'SELECT a.id, r."fullContent" FROM "Announcement" a JOIN "AnnouncementRevision" r ON r."announcementId" = a.id WHERE r.title = $1',
      [noticeTitle],
    );
    createdRichNoticeId = noticeRow.rows[0].id as string;
    const savedHtml = noticeRow.rows[0].fullContent as string;
    const assetMatch = /\/api\/media\/public\/([0-9a-f-]{36})/i.exec(savedHtml);
    expect(assetMatch).not.toBeNull();
    const assetId = assetMatch![1];
    uploadedAssetIds.push(assetId);
    const assetRow = await database.query('SELECT "storageKey" FROM "MediaAsset" WHERE id = $1', [assetId]);
    if (assetRow.rows[0]?.storageKey) uploadedStorageKeys.push(assetRow.rows[0].storageKey);

    // Embedded notice image stays private (404 publicly) before publishing!
    expect((await visitor.request.get(`/api/media/public/${assetId}`)).status()).toBe(404);

    // Submit -> Reviewer sees formatted full information preview -> approves -> publishes.
    const editorCard = page.locator("li", { hasText: noticeTitle }).first();
    await editorCard.getByRole("button", { name: "Submit for review", exact: true }).click();
    await page.getByRole("button", { name: "Confirm submit", exact: true }).click();
    await expect(page.getByRole("status")).toContainText("Notice submitted for review");

    await reviewerPage.goto("/staff/announcements");
    const revCard = reviewerPage.locator("li", { hasText: noticeTitle }).first();
    await expect(revCard.getByRole("heading", { level: 2, name: "Event Schedule", exact: true })).toBeVisible();
    await revCard.getByRole("button", { name: "Approve", exact: true }).click();
    await reviewerPage.getByRole("button", { name: "Confirm approve", exact: true }).click();
    await expect(reviewerPage.getByRole("status")).toContainText("approved and queued");

    await revCard.getByRole("button", { name: "Publish now", exact: true }).click();
    await reviewerPage.getByRole("button", { name: "Confirm publish", exact: true }).click();
    await expect(reviewerPage.getByRole("status")).toContainText("published to the live homepage");

    // Public detail page shows full formatted content + image now returns 200!
    expect((await visitor.request.get(`/api/media/public/${assetId}`)).status()).toBe(200);
    await publicPage.goto(`/announcements/${createdRichNoticeId}`);
    await expect(publicPage.getByRole("heading", { level: 1, name: noticeTitle, exact: true })).toBeVisible();
    await expect(publicPage.getByRole("heading", { level: 2, name: "Event Schedule", exact: true })).toBeVisible();
    await expect(publicPage.locator("article img")).toBeVisible();

    // 4. Seed 4 more live announcements (total 5 live) -> all 5 show on homepage & New notice triggers the 5-live cap popup!
    const existingLiveCountRes = await database.query(
      'SELECT COUNT(*)::int AS count FROM "Announcement" a JOIN "AnnouncementRevision" r ON r.id = a."liveRevisionId" WHERE a."siteId" = $1 AND a."withdrawnAt" IS NULL AND r.status = \'PUBLISHED\'',
      ["main"],
    );
    const needed = Math.max(0, 5 - Number(existingLiveCountRes.rows[0].count));
    for (let i = 1; i <= needed; i += 1) {
      const aId = randomUUID();
      const rId = randomUUID();
      seededNoticeIds.push(aId);
      const publishedAt = new Date(Date.now() - i * 60_000);
      await database.query(
        'INSERT INTO "Announcement" (id, "siteId", "publishedAt", "updatedAt") VALUES ($1, $2, $3, $3)',
        [aId, "main", publishedAt],
      );
      await database.query(
        'INSERT INTO "AnnouncementRevision" (id, "announcementId", number, status, title, summary, "fullContent", version) VALUES ($1, $2, 1, \'PUBLISHED\', $3, $4, \'\', 1)',
        [rId, aId, `Running Notice ${i} ${suffix}`, `Active notice ${i} summary.`],
      );
      await database.query(
        'UPDATE "Announcement" SET "liveRevisionId" = $1 WHERE id = $2',
        [rId, aId],
      );
    }

    await publicPage.goto("/");
    const announcementSection = publicPage.locator("div", { has: publicPage.getByRole("heading", { name: "Latest campus notices", exact: true }) }).first();
    await expect(announcementSection.locator("ul > li")).toHaveCount(5);

    await page.goto("/staff/announcements");
    await page.getByRole("button", { name: "New notice", exact: true }).click();
    const limitDialog = page.getByRole("dialog", { name: "5 running announcements already live", exact: true });
    await expect(limitDialog).toBeVisible();
    await expect(limitDialog).toContainText("withdraw one existing live announcement");
    await limitDialog.getByRole("button", { name: "Close", exact: true }).click();
    await expect(limitDialog).not.toBeVisible();

    // 5. Reviewer opens History, clicks "Revert to Revision X" on the currently live revision, explains what was wrong, confirms "Revert & send to editor" -> live site rolls back immediately & Editor receives the draft + note!
    const revertNote = `Reverted live revision (${suffix}): please shorten the course description before resubmitting.`;
    await reviewerPage.goto("/staff/history");
    const hpRevisions = reviewerPage.getByRole("region", { name: "Homepage revisions", exact: true });
    const liveRow = hpRevisions.locator("li", { hasText: "Live" }).first();
    const liveRevertButton = liveRow.getByRole("button", { name: /^Revert to Revision \d+$/ });
    await expect(liveRevertButton).toBeVisible();
    const revertCount = await hpRevisions.getByRole("button", { name: /^Revert to Revision \d+$/ }).count();
    expect(revertCount).toBeGreaterThanOrEqual(1);
    expect(revertCount).toBeLessThanOrEqual(3);
    await liveRevertButton.click();

    const revertDialog = reviewerPage.getByRole("dialog", { name: /Revert Revision \d+ to Revision \d+\?/i });
    await expect(revertDialog).toBeVisible();
    await revertDialog.getByLabel(/Why does Revision \d+ need to revert/i).fill(revertNote);
    await revertDialog.getByRole("button", { name: "Revert & send to editor", exact: true }).click();
    await expect(reviewerPage.getByRole("status")).toContainText("Live homepage reverted");

    // Live public homepage immediately rolled back (newly published course is no longer live!).
    await publicPage.goto("/");
    await expect(publicPage.getByRole("heading", { level: 3, name: courseTitle, exact: true })).toHaveCount(0);

    const latestAfterRevert = await database.query(
      'SELECT id FROM "HomepageRevision" WHERE "siteId" = $1 ORDER BY number DESC LIMIT 1',
      ["main"],
    );
    revertedDraftId = latestAfterRevert.rows[0]?.id ?? null;

    await page.goto("/staff/editor");
    await expect(page.getByText(revertNote, { exact: false })).toBeVisible();
    await page.goto("/staff/homepage");
    await expect(page.getByRole("region", { name: "Reviewer revert note", exact: true })).toContainText(revertNote);
  } finally {
    await database.query("ROLLBACK");
    if (originalLiveRevId) {
      await database.query('UPDATE "Site" SET "liveRevisionId" = $1 WHERE id = $2', [originalLiveRevId, "main"]);
    }
    if (revertedDraftId && revertedDraftId !== fixtureRevId && revertedDraftId !== originalLiveRevId) {
      await database.query('DELETE FROM "HomepageRevision" WHERE id = $1 AND "siteId" = $2', [revertedDraftId, "main"]);
    }
    if (fixtureRevId) {
      await database.query('DELETE FROM "HomepageRevision" WHERE id = $1 AND "siteId" = $2', [fixtureRevId, "main"]);
    }
    const allNoticeIds = [...seededNoticeIds, ...(createdRichNoticeId ? [createdRichNoticeId] : [])];
    for (const id of allNoticeIds) {
      await database.query('UPDATE "Announcement" SET "liveRevisionId" = NULL WHERE id = $1', [id]);
      await database.query('DELETE FROM "Announcement" WHERE id = $1', [id]);
    }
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
