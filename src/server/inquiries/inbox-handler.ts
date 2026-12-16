import { authorizeStaff, StaffAccessError } from "../auth/authorize";
import type { StaffAuth } from "../auth/config";
import { privateJson as json, readJsonBody } from "../http/json";
import type { InquiryDetail, InquiryListItem, UpdateInquiryResult } from "./inbox";

export type InboxStore = {
  list(): Promise<InquiryListItem[]>;
  detail(inquiryId: unknown): Promise<InquiryDetail | null>;
  update(inquiryId: unknown, value: unknown): Promise<UpdateInquiryResult>;
};

export async function handleStaffInquiryList(auth: StaffAuth, request: Request, store: InboxStore) {
  try {
    if (request.method !== "GET") return json({ message: "Request denied." }, 405);
    await authorizeStaff(auth, request.headers, "inquiries", "read");
    return json({ inquiries: await store.list() });
  } catch (error) {
    if (error instanceof StaffAccessError) return json({ message: "Staff access denied." }, error.status);
    return json({ message: "Could not load inquiries." }, 500);
  }
}

export async function handleStaffInquiryDetail(
  auth: StaffAuth,
  request: Request,
  origin: string,
  inquiryId: unknown,
  store: InboxStore,
) {
  try {
    if (request.method === "GET") {
      await authorizeStaff(auth, request.headers, "inquiries", "read");
      const inquiry = await store.detail(inquiryId);
      return inquiry ? json({ inquiry }) : json({ message: "Inquiry not found." }, 404);
    }
    if (request.method === "POST") {
      if (request.headers.get("origin") !== origin) return json({ message: "Request denied." }, 403);
      await authorizeStaff(auth, request.headers, "inquiries", "handle");
      if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") {
        return json({ message: "Send the update as JSON." }, 415);
      }
      const body = await readJsonBody(request, 1024);
      if (body.error) return json({ message: "The update request is invalid." }, body.error === "tooLarge" ? 413 : 400);
      const result = await store.update(inquiryId, body.value);
      if (result.kind === "updated") return json({ inquiry: result.inquiry });
      return json({ message: result.message }, result.kind === "notFound" ? 404 : 400);
    }
    return json({ message: "Request denied." }, 405);
  } catch (error) {
    if (error instanceof StaffAccessError) return json({ message: "Staff access denied." }, error.status);
    return json({ message: "Could not update or load the inquiry." }, 500);
  }
}
