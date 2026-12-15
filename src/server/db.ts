import "server-only";
import { PrismaClient } from "../generated/prisma/client";
import { createDatabaseClient } from "./database/client";
import { getApplicationDatabaseUrl } from "./database/environment";

const globalDatabase = globalThis as unknown as {
  database?: { $disconnect(): Promise<void> };
};

export function getDatabase() {
  const cached = globalDatabase.database;
  if (cached instanceof PrismaClient) {
    return cached;
  }

  const database = createDatabaseClient(getApplicationDatabaseUrl(process.env));
  globalDatabase.database = database;

  // A regenerated client has a new constructor after development hot reload.
  if (cached) {
    void cached.$disconnect().catch(() => undefined);
  }
  return database;
}
