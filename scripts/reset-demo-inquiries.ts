import "dotenv/config";
import { createDatabaseClient } from "../src/server/database/client";
import { getApplicationDatabaseUrl } from "../src/server/database/environment";
import { resetDemoInquiries } from "../src/server/inquiries/inbox";

const database = createDatabaseClient(getApplicationDatabaseUrl(process.env));

try {
  const removed = await resetDemoInquiries(database);
  console.log(`Removed ${removed} demo inquiries from mindspire_dev.`);
} catch {
  console.error("Could not reset demo inquiries. Verify database setup and migrations.");
  process.exitCode = 1;
} finally {
  await database.$disconnect();
}
