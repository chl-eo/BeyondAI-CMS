import type { Action } from "../../features/auth/permissions";
import { authorizeStaff, StaffAccessError } from "../auth/authorize";
import type { StaffAuth } from "../auth/config";
import { privateJson as json, readJsonBody } from "../http/json";
import type { AnnouncementActor, AnnouncementMutationResult } from "./service";

export async function handleAnnouncementMutation(
  auth: StaffAuth,
  request: Request,
  origin: string,
  requiredActions: readonly Action[],
  execute: (body: unknown, actor: AnnouncementActor) => Promise<AnnouncementMutationResult>,
  onSuccess?: (result: AnnouncementMutationResult) => void,
) {
  try {
    if (request.method !== "POST") return json({ message: "Request denied." }, 405);
    if (request.headers.get("origin") !== origin) return json({ message: "Request denied." }, 403);
    let session = await authorizeStaff(auth, request.headers, "announcements", requiredActions[0]);
    for (const action of requiredActions.slice(1)) {
      session = await authorizeStaff(auth, request.headers, "announcements", action);
    }
    if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") {
      return json({ message: "Send the request as JSON." }, 415);
    }
    const body = await readJsonBody(request, 65536);
    if (body.error) {
      return json({ message: "The request is invalid or too large." }, body.error === "tooLarge" ? 413 : 400);
    }
    const result = await execute(body.value, { id: session.user.id, name: session.user.name });
    if (result.kind === "invalid") return json({ message: result.message, field: result.field }, 400);
    if (result.kind === "forbidden") return json({ message: result.message }, 403);
    if (result.kind === "conflict") return json({ message: result.message, ...(result.code ? { code: result.code } : {}) }, 409);
    onSuccess?.(result);
    return json(result);
  } catch (error) {
    if (error instanceof StaffAccessError) return json({ message: "Staff access denied." }, error.status);
    return json({ message: "Could not complete the announcement request." }, 500);
  }
}
