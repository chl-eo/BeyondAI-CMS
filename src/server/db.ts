import "server-only";
import type { PrismaClient } from "../generated/prisma/client";
import { createDatabaseClient } from "./database/client";
import { getApplicationDatabaseUrl } from "./database/environment";

const globalDatabase = globalThis as unknown as {
  database?: PrismaClient;
};

export function getDatabase(): PrismaClient {
  if (!globalDatabase.database) {
    globalDatabase.database = createDatabaseClient(getApplicationDatabaseUrl(process.env));
  }
  return globalDatabase.database;
}
