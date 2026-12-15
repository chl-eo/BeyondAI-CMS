import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { parse } from "dotenv";
import { createDatabaseClient } from "../src/server/database/client";
import { parseLocalDatabase } from "../src/server/database/environment";
import { readAuthEnvironment } from "../src/server/auth/environment";
import { provisionStaff } from "../src/server/auth/provision";

async function main() {
  if (!existsSync(".env")) throw new Error("Database setup required.");
  let content = readFileSync(".env", "utf8");
  let environment = parse(content);
  parseLocalDatabase(environment.DATABASE_URL, "development");
  if (!environment.BETTER_AUTH_SECRET || environment.BETTER_AUTH_SECRET.includes("CHANGE_ME")) {
    const secret = randomBytes(32).toString("hex");
    const line = `BETTER_AUTH_SECRET="${secret}"`;
    content = /^BETTER_AUTH_SECRET=.*$/m.test(content)
      ? content.replace(/^BETTER_AUTH_SECRET=.*$/m, line)
      : content.trimEnd() + "\n" + line + "\n";
  }
  if (!environment.BETTER_AUTH_URL) {
    content = content.trimEnd() + '\nBETTER_AUTH_URL="http://127.0.0.1:3000"\n';
  }
  environment = parse(content);
  readAuthEnvironment({ ...process.env, ...environment });
  writeFileSync(".env.staff.tmp", content, { mode: 0o600 });
  renameSync(".env.staff.tmp", ".env");

  if (!existsSync(".env.staff")) {
    const credentials = [
      'EDITOR_EMAIL="editor@mindspire.example"',
      `EDITOR_PASSWORD="${randomBytes(24).toString("base64url")}"`,
      'REVIEWER_EMAIL="reviewer@mindspire.example"',
      `REVIEWER_PASSWORD="${randomBytes(24).toString("base64url")}"`,
      "",
    ].join("\n");
    writeFileSync(".env.staff", credentials, { mode: 0o600, flag: "wx" });
  }
  const credentials = parse(readFileSync(".env.staff", "utf8"));
  const database = createDatabaseClient(environment.DATABASE_URL);
  try {
    const created = await provisionStaff(database, [
      { role: "EDITOR", name: "Alex Reyes", email: credentials.EDITOR_EMAIL, password: credentials.EDITOR_PASSWORD },
      { role: "REVIEWER", name: "Sam Lee", email: credentials.REVIEWER_EMAIL, password: credentials.REVIEWER_PASSWORD },
    ]);
    console.log(`${created} staff accounts created. Both accounts are ready.`);
    console.log("Open .env.staff privately for the sign-in credentials.");
  } finally {
    await database.$disconnect();
  }
}

main().catch(() => {
  console.error("Staff setup failed. Check database setup, migrations and the private credentials file.");
  process.exitCode = 1;
});
