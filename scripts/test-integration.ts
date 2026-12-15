import "dotenv/config";
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { Client } from "pg";
import { getTestDatabaseUrl } from "../src/server/database/environment";

async function main() {
  // Verify the dedicated test target before applying migrations or writing test data.
  const testUrl = getTestDatabaseUrl(process.env);
  const connection = new Client({ connectionString: testUrl, connectionTimeoutMillis: 5_000 });
  try {
    await connection.connect();
    const result = await connection.query(
      "SELECT current_database() AS database, current_user AS account",
    );
    const identity = result.rows[0];
    if (identity.database !== "mindspire_test" || identity.account !== "mindspire_test") {
      throw new Error("The test database identity does not match the configured target.");
    }
  } finally {
    await connection.end();
  }

  const require = createRequire(import.meta.url);
  const environment = { ...process.env, DATABASE_URL: testUrl };
  console.log("Applying migrations to mindspire_test before integration tests.");
  const migration = spawnSync(process.execPath, [
    require.resolve("prisma/build/index.js"), "migrate", "deploy",
  ], { stdio: "inherit", env: environment });
  if (migration.status !== 0) {
    process.exitCode = 1;
    return;
  }
  const tests = spawnSync(process.execPath, [
    join(dirname(require.resolve("vitest/package.json")), "vitest.mjs"),
    "run", "--config", "vitest.integration.config.mts",
  ], { stdio: "inherit", env: process.env });
  process.exitCode = tests.status ?? 1;
}

main().catch(() => {
  console.error("Integration tests stopped before migrations. Configure separate local mindspire_dev and mindspire_test accounts and databases.");
  process.exitCode = 1;
});
