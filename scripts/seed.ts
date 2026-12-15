import "dotenv/config";
import { createDatabaseClient } from "../src/server/database/client";
import { parseLocalDatabase } from "../src/server/database/environment";
import { seedHomepage } from "../src/server/homepage/seed";

async function main() {
  const url = parseLocalDatabase(process.env.DATABASE_URL, "development");
  const database = createDatabaseClient(url.toString());
  try {
    const created = await seedHomepage(database);
    console.log(created
      ? "Created a published homepage and a separate draft."
      : "Existing homepage revisions preserved.");
  } finally {
    await database.$disconnect();
  }
}

main().catch(() => {
  console.error("Seeding failed. Check the local database and apply migrations before retrying.");
  process.exitCode = 1;
});
