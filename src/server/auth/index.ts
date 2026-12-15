import "server-only";
import { getDatabase } from "../db";
import { createStaffAuth } from "./config";
import { readAuthEnvironment } from "./environment";

export function getAuth() {
  return createStaffAuth(getDatabase(), readAuthEnvironment(process.env));
}
