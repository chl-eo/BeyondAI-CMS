import { revalidatePath } from "next/cache";
import { getAuth } from "@/server/auth";
import { readAuthEnvironment } from "@/server/auth/environment";
import { getDatabase } from "@/server/db";
import { createPublishStore } from "@/server/homepage/publish";
import { handleHomepagePublish } from "@/server/homepage/review-handler";

export function POST(request: Request) {
  return handleHomepagePublish(
    getAuth(),
    request,
    readAuthEnvironment(process.env).baseURL,
    createPublishStore(getDatabase()),
    () => revalidatePath("/"),
  );
}
