import { getAuth } from "@/server/auth";
import { readAuthEnvironment } from "@/server/auth/environment";
import { getDatabase } from "@/server/db";
import { createRestoreStore } from "@/server/homepage/history";
import { handleHomepageRestore } from "@/server/homepage/review-handler";

export function POST(request: Request) {
  return handleHomepageRestore(getAuth(), request, readAuthEnvironment(process.env).baseURL, createRestoreStore(getDatabase()));
}
