import { revalidatePath } from "next/cache";
import { getAuth } from "@/server/auth";
import { readAuthEnvironment } from "@/server/auth/environment";
import { getDatabase } from "@/server/db";
import { createRevertStore } from "@/server/homepage/history";
import { handleHomepageRevert } from "@/server/homepage/review-handler";

export function POST(request: Request) {
  return handleHomepageRevert(
    getAuth(),
    request,
    readAuthEnvironment(process.env).baseURL,
    createRevertStore(getDatabase()),
    () => revalidatePath("/"),
  );
}
