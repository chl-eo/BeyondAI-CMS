import "dotenv/config";
import { randomUUID } from "node:crypto";
import { Client } from "pg";
import { expect, test } from "vitest";
import { createDatabaseClient } from "../../src/server/database/client";
import { getTestDatabaseUrl, parseLocalDatabase } from "../../src/server/database/environment";

test("a test write stays in its database and cannot use the development database", async () => {
  const testingUrl = getTestDatabaseUrl(process.env);
  const developmentUrl = parseLocalDatabase(process.env.DATABASE_URL, "development");
  const testing = createDatabaseClient(testingUrl);
  const development = createDatabaseClient(developmentUrl.toString());
  const marker = "integration-" + randomUUID();
  try {
    await testing.site.create({ data: { id: marker, name: "Fictional test site" } });
    expect(await testing.site.findUnique({ where: { id: marker } })).not.toBeNull();
    expect(await development.site.findUnique({ where: { id: marker } })).toBeNull();

    const developmentName = (await development.site.findUniqueOrThrow({
      where: { id: "main" },
    })).name;
    expect(developmentName.length).toBeGreaterThan(0);

    const forbidden = new URL(testingUrl);
    forbidden.pathname = developmentUrl.pathname;
    const outsider = new Client({ connectionString: forbidden.toString(), connectionTimeoutMillis: 5_000 });
    try {
      await expect(outsider.connect()).rejects.toMatchObject({ code: "42501" });
    } finally {
      await outsider.end();
    }
  } finally {
    try {
      await testing.site.deleteMany({ where: { id: marker } });
    } finally {
      await Promise.all([testing.$disconnect(), development.$disconnect()]);
    }
  }
});
