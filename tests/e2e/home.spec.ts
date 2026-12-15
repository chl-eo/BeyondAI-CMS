import "dotenv/config";
import { expect, test } from "@playwright/test";
import { Client } from "pg";
import { getTestDatabaseUrl } from "../../src/server/database/environment";

test("the homepage shows its published headline and excludes the newer draft", async ({ page }) => {
  const database = new Client({ connectionString: getTestDatabaseUrl(process.env), connectionTimeoutMillis: 5_000 });
  let published: { name: string; headline: string } | undefined;
  let draft: { headline: string } | undefined;
  try {
    await database.connect();
    const current = await database.query(
      `SELECT s.name, r.headline FROM "Site" s
       JOIN "HomepageRevision" r ON r.id = s."liveRevisionId" AND r."siteId" = s.id
       WHERE s.id = $1 AND r.status = 'PUBLISHED'`,
      ["main"],
    );
    const pending = await database.query(
      `SELECT headline FROM "HomepageRevision"
       WHERE "siteId" = $1 AND status = 'DRAFT' ORDER BY number DESC LIMIT 1`,
      ["main"],
    );
    published = current.rows[0];
    draft = pending.rows[0];
  } finally {
    await database.end();
  }
  if (!published) throw new Error("Run npm.cmd run db:seed before browser tests.");

  const response = await page.goto("/");

  expect(response?.status()).toBe(200);
  await expect(page).toHaveTitle("Mindspire University");
  await expect(
    page.getByRole("heading", { level: 1, name: published.headline, exact: true }),
  ).toBeVisible();
  await expect(page.getByText(published.name, { exact: true })).toBeVisible();
  if (draft && draft.headline !== published.headline) {
    await expect(page.getByText(draft.headline, { exact: true })).toHaveCount(0);
    expect(await response?.text()).not.toContain(draft.headline);
  }

  const hasHorizontalOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth,
  );
  expect(hasHorizontalOverflow).toBe(false);
});
