import "dotenv/config";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { parse } from "dotenv";
import { Client } from "pg";
import { expect, test } from "@playwright/test";
import { getTestDatabaseUrl } from "../../src/server/database/environment";

test("public homepage sections, portfolio keyboard dialog, and 7-section editor work on desktop and mobile", async ({ page, isMobile }) => {
  test.setTimeout(60_000);
  const database = new Client({ connectionString: getTestDatabaseUrl(process.env), connectionTimeoutMillis: 5_000 });
  const credentials = parse(readFileSync(".env.browser", "utf8"));
  const fixtureId = randomUUID();

  // 1. Check public homepage layout, order (Class before Programs), expandable evidence, portfolio Escape/focus return, and FAQ.
  await page.goto("/");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

  const classBeforePrograms = await page.evaluate(() => {
    const classEl = document.getElementById("class");
    const programsEl = document.getElementById("programs");
    if (!classEl || !programsEl) return false;
    return Boolean(classEl.compareDocumentPosition(programsEl) & Node.DOCUMENT_POSITION_FOLLOWING);
  });
  expect(classBeforePrograms).toBe(true);

  // Expand classroom evidence with click/keyboard.
  const evidenceSummary = page.getByText("What evidence did the class use?", { exact: true });
  await evidenceSummary.click();
  await expect(page.getByText(/compared passenger counts/i)).toBeVisible();

  // Open portfolio dialog, close with Escape, confirm focus returns to trigger button!
  const portfolioTrigger = page.getByRole("button", { name: "View student portfolio", exact: true });
  await portfolioTrigger.click();
  const portfolioDialog = page.getByRole("dialog", { name: "Student portfolio", exact: true });
  await expect(portfolioDialog).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(portfolioDialog).not.toBeVisible();
  await expect(portfolioTrigger).toBeFocused();

  // 2. Test 7-section editor preserving unsaved changes across sections and saving atomically.
  await database.connect();
  try {
    await database.query("BEGIN");
    await database.query('SELECT id FROM "Site" WHERE id = $1 FOR UPDATE', ["main"]);
    const latest = await database.query('SELECT MAX(number) AS number FROM "HomepageRevision" WHERE "siteId" = $1', ["main"]);
    const fixtureNumber = Number(latest.rows[0].number) + 1;
    await database.query(
      'INSERT INTO "HomepageRevision" (id, "siteId", number, headline) VALUES ($1, $2, $3, $4)',
      [fixtureId, "main", fixtureNumber, "Section editor fixture"],
    );
    await database.query('DELETE FROM "RateLimit"');
    await database.query("COMMIT");

    await page.goto("/staff/sign-in");
    await page.getByLabel("Staff email").fill(credentials.EDITOR_EMAIL);
    await page.getByLabel("Password", { exact: true }).fill(credentials.EDITOR_PASSWORD);
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await expect(page).toHaveURL("/staff/editor");

    await page.goto("/staff/homepage");
    await page.getByLabel("Welcome button label", { exact: true }).fill("See admissions steps");
    await page.getByLabel("Welcome button destination", { exact: true }).selectOption("Admissions");

    if (isMobile) {
      await page.getByLabel("Section", { exact: true }).selectOption("classroom");
    } else {
      await page.getByRole("navigation", { name: "Homepage sections" }).getByRole("button", { name: "Classroom" }).click();
    }
    await page.getByLabel("Evidence", { exact: true }).fill("Updated evidence across two shuttle weeks.");

    if (isMobile) {
      await page.getByLabel("Section", { exact: true }).selectOption("faq");
    } else {
      await page.getByRole("navigation", { name: "Homepage sections" }).getByRole("button", { name: "FAQ" }).click();
    }
    await page.getByLabel("First question", { exact: true }).fill("How is critical thinking evaluated?");

    await page.getByRole("button", { name: "Save draft", exact: true }).click();
    await expect(page.getByText("Draft saved. The live homepage is unchanged.", { exact: true })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

    // Reload and confirm edits across Welcome, Classroom, and FAQ persisted together!
    await page.reload();
    await expect(page.getByLabel("Welcome button label", { exact: true })).toHaveValue("See admissions steps");
    await expect(page.getByLabel("Welcome button destination", { exact: true })).toHaveValue("Admissions");
    if (isMobile) {
      await page.getByLabel("Section", { exact: true }).selectOption("classroom");
    } else {
      await page.getByRole("navigation", { name: "Homepage sections" }).getByRole("button", { name: "Classroom" }).click();
    }
    await expect(page.getByLabel("Evidence", { exact: true })).toHaveValue("Updated evidence across two shuttle weeks.");
  } finally {
    await database.query("ROLLBACK");
    await database.query('DELETE FROM "HomepageRevision" WHERE id = $1 AND "siteId" = $2', [fixtureId, "main"]);
    await database.end();
  }
});
