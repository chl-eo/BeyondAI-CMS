import { getAuth } from "@/server/auth";
import { readAuthEnvironment } from "@/server/auth/environment";
import { getDatabase } from "@/server/db";
import { createDraftStore } from "@/server/homepage/draft";
import { handleHeadlineDraft } from "@/server/homepage/handler";

function handle(request: Request) {
  return handleHeadlineDraft(getAuth(), request, readAuthEnvironment(process.env).baseURL, createDraftStore(getDatabase()));
}

export const GET = handle;
export const POST = handle;
