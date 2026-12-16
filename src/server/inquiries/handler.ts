import { privateJson as json, readJsonBody } from "../http/json";
import type { InquirySubmitResult } from "./service";

export type InquiryStore = {
  submit(value: unknown): Promise<InquirySubmitResult>;
};

export async function handlePublicInquirySubmit(
  request: Request,
  origin: string,
  store: InquiryStore,
) {
  try {
    if (request.method !== "POST") return json({ message: "Request denied." }, 405);
    if (request.headers.get("origin") !== origin) return json({ message: "Request denied." }, 403);
    if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") {
      return json({ message: "Send the inquiry as JSON." }, 415);
    }
    const body = await readJsonBody(request, 4096);
    if (body.error) {
      return json(
        { message: body.error === "tooLarge" ? "The inquiry request is too large." : "Check the form fields and try again." },
        body.error === "tooLarge" ? 413 : 400,
      );
    }
    const result = await store.submit(body.value);
    if (result.kind === "invalid") return json({ message: result.message, field: result.field }, 400);
    if (result.kind === "rateLimited") return json({ message: result.message }, 429);
    if (result.kind === "duplicate") return json({ status: "received", duplicate: true }, 200);
    return json({ status: "received" }, 201);
  } catch {
    return json({ message: "Could not send your question right now. Please try again." }, 500);
  }
}
