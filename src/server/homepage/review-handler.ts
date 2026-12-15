import { authorizeStaff, StaffAccessError } from "../auth/authorize";
import type { StaffAuth } from "../auth/config";
import { privateJson as json, readJsonBody } from "../http/json";
import type { HomepagePreview } from "./preview";
import type { SubmissionStore } from "./submit";

export async function handleHomepagePreview(auth: StaffAuth, request: Request, read: () => Promise<HomepagePreview | null>) {
  try {
    await authorizeStaff(auth, request.headers, "homepage", "preview");
    const preview = await read();
    return preview ? json({ preview }) : json({ message: "This saved preview is unavailable. The revision may have changed." }, 404);
  } catch (error) {
    if (error instanceof StaffAccessError) return json({ message: "Staff access denied." }, error.status);
    return json({ message: "Could not load the private preview." }, 500);
  }
}

export async function handleHomepageSubmission(auth: StaffAuth, request: Request, origin: string, store: SubmissionStore) {
  try {
    if (request.method !== "POST") return json({ message: "Request denied." }, 405);
    if (request.headers.get("origin") !== origin) return json({ message: "Request denied." }, 403);
    const session = await authorizeStaff(auth, request.headers, "homepage", "submit");
    if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") {
      return json({ message: "Send the submission as JSON." }, 415);
    }
    const body = await readJsonBody(request);
    if (body.error) return json({ message: "The submission request is invalid or too large." }, body.error === "tooLarge" ? 413 : 400);
    const result = await store.submit(body.value, { id: session.user.id, name: session.user.name });
    if (result.kind === "invalid") return json({ message: result.message }, 400);
    if (result.kind === "conflict") return json({ message: result.message }, 409);
    return json(result);
  } catch (error) {
    if (error instanceof StaffAccessError) return json({ message: "Staff access denied." }, error.status);
    return json({ message: "Could not verify the submission. Retry to check its status." }, 500);
  }
}
