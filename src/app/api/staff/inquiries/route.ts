import { getAuth } from "@/server/auth";
import { getDatabase } from "@/server/db";
import { createInboxStore } from "@/server/inquiries/inbox";
import { handleStaffInquiryList } from "@/server/inquiries/inbox-handler";

export function GET(request: Request) {
  return handleStaffInquiryList(getAuth(), request, createInboxStore(getDatabase()));
}
