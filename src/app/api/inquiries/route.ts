import { readAuthEnvironment } from "@/server/auth/environment";
import { getDatabase } from "@/server/db";
import { handlePublicInquirySubmit } from "@/server/inquiries/handler";
import { createInquiryStore } from "@/server/inquiries/service";

export function POST(request: Request) {
  return handlePublicInquirySubmit(
    request,
    readAuthEnvironment(process.env).baseURL,
    createInquiryStore(getDatabase()),
  );
}
