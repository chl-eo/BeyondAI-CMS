import { getAuth } from "@/server/auth";
import { readAuthEnvironment } from "@/server/auth/environment";
import { getDatabase } from "@/server/db";
import { handleAnnouncementMutation } from "@/server/announcements/handler";
import { createAnnouncementStore } from "@/server/announcements/service";

export function POST(request: Request) {
  const store = createAnnouncementStore(getDatabase());
  return handleAnnouncementMutation(getAuth(), request, readAuthEnvironment(process.env).baseURL, ["approve", "requestChanges"], (body, actor) => store.review(body, actor));
}
