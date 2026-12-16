import { getAuth } from "@/server/auth";
import { readAuthEnvironment } from "@/server/auth/environment";
import { getDatabase } from "@/server/db";
import { createInboxStore } from "@/server/inquiries/inbox";
import { handleStaffInquiryDetail } from "@/server/inquiries/inbox-handler";

export async function GET(request: Request, context: { params: Promise<{ inquiryId: string }> }) {
  const { inquiryId } = await context.params;
  return handleStaffInquiryDetail(getAuth(), request, readAuthEnvironment(process.env).baseURL, inquiryId, createInboxStore(getDatabase()));
}

export async function POST(request: Request, context: { params: Promise<{ inquiryId: string }> }) {
  const { inquiryId } = await context.params;
  return handleStaffInquiryDetail(getAuth(), request, readAuthEnvironment(process.env).baseURL, inquiryId, createInboxStore(getDatabase()));
}
