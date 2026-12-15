import { getAuth } from "@/server/auth";
import { readAuthEnvironment } from "@/server/auth/environment";
import { handleStaffAuth } from "@/server/auth/handler";

export const dynamic = "force-dynamic";

async function handle(request: Request) {
  return handleStaffAuth(getAuth(), request, readAuthEnvironment(process.env).baseURL);
}

export { handle as GET, handle as POST };
