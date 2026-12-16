import { revalidatePath } from "next/cache";
import { getAuth } from "@/server/auth";
import { readAuthEnvironment } from "@/server/auth/environment";
import { getDatabase } from "@/server/db";
import { handleAnnouncementMutation } from "@/server/announcements/handler";
import { createAnnouncementStore } from "@/server/announcements/service";

export function POST(request: Request) {
  const store = createAnnouncementStore(getDatabase());
  return handleAnnouncementMutation(
    getAuth(),
    request,
    readAuthEnvironment(process.env).baseURL,
    ["requestChanges"],
    (body, actor) => store.revert(body, actor),
    result => {
      if ("announcementId" in result) {
        revalidatePath("/");
        revalidatePath(`/announcements/${result.announcementId}`);
      }
    },
  );
}
