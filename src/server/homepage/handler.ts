import { authorizeStaff, StaffAccessError } from "../auth/authorize";
import type { StaffAuth } from "../auth/config";
import type { DraftStore } from "./draft";
import { privateJson as json, readJsonBody } from "../http/json";

export async function handleHeadlineDraft(auth: StaffAuth, request: Request, origin: string, store: DraftStore) {
  try {
    if (!["GET", "POST"].includes(request.method)) return json({ message: "Request denied." }, 405);
    if (request.method === "POST" && request.headers.get("origin") !== origin) {
      return json({ message: "Request denied." }, 403);
    }
    // Editing access protects both the draft contents and the write, including direct API calls.
    await authorizeStaff(auth, request.headers, "homepage", "edit");
    if (request.method === "GET") return json({ draft: await store.read() });
    if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") {
      return json({ message: "Send the save request as JSON." }, 415);
    }
    const body = await readJsonBody(request);
    if (body.error) return json({ message: body.error === "tooLarge" ? "The save request is too large." : "The save request is invalid." }, body.error === "tooLarge" ? 413 : 400);
    const result = await store.save(body.value);
    if (result.kind === "invalid") return json({ message: result.message, field: result.field }, 400);
    if (result.kind === "conflict") return json({ message: "The saved draft has changed.", draft: result.draft }, 409);
    return json({ draft: result.draft });
  } catch (error) {
    if (error instanceof StaffAccessError) return json({ message: "Staff access denied." }, error.status);
    return json({ message: "Could not save or load the draft. Your text has not been cleared." }, 500);
  }
}
