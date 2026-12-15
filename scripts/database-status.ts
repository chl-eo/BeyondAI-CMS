import "dotenv/config";
import { createDatabaseClient } from "../src/server/database/client";
import { parseLocalDatabase } from "../src/server/database/environment";

async function main() {
  const url = parseLocalDatabase(process.env.DATABASE_URL, "development");
  const database = createDatabaseClient(url.toString());
  try {
    const site = await database.site.findUnique({ where: { id: "main" } });
    if (!site) throw new Error("Run migrations first.");
    console.log("mindspire_dev connected. Site configuration is ready.");
  } finally {
    await database.$disconnect();
  }
}

main().catch(() => {
  console.error("Database unavailable. Run db:setup and db:migrate, then retry db:status.");
  process.exitCode = 1;
});
