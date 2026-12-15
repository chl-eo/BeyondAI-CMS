import { getAuth } from "@/server/auth";
import { readAuthEnvironment } from "@/server/auth/environment";
import { getDatabase } from "@/server/db";
import { createStartDraftStore } from "@/server/homepage/draft";
import { handleStartDraft } from "@/server/homepage/handler";

export function POST(request: Request) {
  return handleStartDraft(getAuth(), request, readAuthEnvironment(process.env).baseURL, createStartDraftStore(getDatabase()));
}
