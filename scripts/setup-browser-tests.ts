import "dotenv/config";
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { spawnSync } from "node:child_process";
import { parse } from "dotenv";
import { createDatabaseClient } from "../src/server/database/client";
import { parseLocalDatabase } from "../src/server/database/environment";
import { provisionStaff } from "../src/server/auth/provision";
import { seedHomepage } from "../src/server/homepage/seed";

async function main() {
  if (process.env.MINDSPIRE_BROWSER_TESTS !== "1") throw new Error("Use the configured browser test runner.");
  const url = parseLocalDatabase(process.env.DATABASE_URL, "test");
  const database = createDatabaseClient(url.toString());
  try {
    const [identity] = await database.$queryRaw<{ database: string; account: string }[]>`
      SELECT current_database() AS database, current_user AS account`;
    if (identity?.database !== "mindspire_test" || identity.account !== "mindspire_test") {
      throw new Error("The browser test target is invalid.");
    }
    const require = createRequire(import.meta.url);
    const migration = spawnSync(process.execPath, [require.resolve("prisma/build/index.js"), "migrate", "deploy"], {
      stdio: "inherit", env: process.env,
    });
    if (migration.status !== 0) throw new Error("Browser test migrations failed.");

    if (!existsSync(".env.browser")) {
      writeFileSync(".env.browser", [
        'EDITOR_EMAIL="browser-editor@mindspire.example"',
        `EDITOR_PASSWORD="${randomBytes(24).toString("base64url")}"`,
        'REVIEWER_EMAIL="browser-reviewer@mindspire.example"',
        `REVIEWER_PASSWORD="${randomBytes(24).toString("base64url")}"`, "",
      ].join("\n"), { mode: 0o600, flag: "wx" });
    }
    const credentials = parse(readFileSync(".env.browser", "utf8"));
    await provisionStaff(database, [
      { role: "EDITOR", name: "Test Editor", email: credentials.EDITOR_EMAIL, password: credentials.EDITOR_PASSWORD },
      { role: "REVIEWER", name: "Test Reviewer", email: credentials.REVIEWER_EMAIL, password: credentials.REVIEWER_PASSWORD },
    ]);
    await seedHomepage(database);
    console.log("Browser test data is ready in mindspire_test. Development data is unchanged.");
  } finally { await database.$disconnect(); }
}

main().catch(() => {
  console.error("Browser test setup failed. Verify the isolated test database and .env.browser credentials.");
  process.exitCode = 1;
});
