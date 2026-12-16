import { PHOTO_MAX_BYTES, staffMediaPath } from "../../features/media/photo";
import { authorizeStaff, StaffAccessError } from "../auth/authorize";
import type { StaffAuth } from "../auth/config";
import { privateJson as json } from "../http/json";
import type { PhotoUploadResult } from "./storage";

export type PhotoUploadStore = {
  upload(buffer: Buffer, actor: { id: string }, claimedMimeType?: string): Promise<PhotoUploadResult>;
};

export type MediaReadResult = { bytes: Buffer; mimeType: string } | null;

export async function handlePhotoUpload(
  auth: StaffAuth,
  request: Request,
  origin: string,
  store: PhotoUploadStore,
  resource: "homepage" | "announcements" = "homepage",
) {
  try {
    if (request.method !== "POST") return json({ message: "Request denied." }, 405);
    if (request.headers.get("origin") !== origin) return json({ message: "Request denied." }, 403);
    const session = await authorizeStaff(auth, request.headers, resource, "edit");

    const contentType = request.headers.get("content-type")?.toLowerCase() || "";
    if (!contentType.startsWith("multipart/form-data")) {
      return json({ message: "Upload the photo as multipart form data." }, 415);
    }

    const declaredLength = Number(request.headers.get("content-length") || "0");
    // Allow small multipart header overhead above the 5 MB binary photo cap.
    if (declaredLength > PHOTO_MAX_BYTES + 65_536) {
      return json({ message: "Choose a photo of 5 MB or smaller." }, 413);
    }

    let form: FormData;
    try {
      form = await request.formData();
    } catch {
      return json({ message: "Could not read the uploaded photo." }, 400);
    }

    const entry = form.get("file");
    if (!(entry instanceof File)) {
      return json({ message: "Select a JPEG, PNG or WebP photo to upload." }, 400);
    }
    if (entry.size > PHOTO_MAX_BYTES) {
      return json({ message: "Choose a photo of 5 MB or smaller." }, 413);
    }
    const buffer = Buffer.from(await entry.arrayBuffer());
    const result = await store.upload(buffer, { id: session.user.id }, entry.type || undefined);
    if (result.kind === "invalid") {
      return json({ message: result.message }, result.status);
    }
    return json({
      asset: {
        ...result.asset,
        url: staffMediaPath(result.asset.id),
      },
    });
  } catch (error) {
    if (error instanceof StaffAccessError) return json({ message: "Staff access denied." }, error.status);
    return json({ message: "Could not upload the photo. Please try again." }, 500);
  }
}

export async function handleStaffMediaRead(
  auth: StaffAuth,
  request: Request,
  read: () => Promise<MediaReadResult>,
) {
  try {
    await authorizeStaff(auth, request.headers, "homepage", "preview");
    const media = await read();
    if (!media) return json({ message: "Photo not found." }, 404);
    return new Response(new Uint8Array(media.bytes), {
      status: 200,
      headers: {
        "Content-Type": media.mimeType,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    if (error instanceof StaffAccessError) return json({ message: "Staff access denied." }, error.status);
    return json({ message: "Could not load the photo." }, 500);
  }
}

export async function handlePublicMediaRead(read: () => Promise<MediaReadResult>) {
  try {
    const media = await read();
    if (!media) {
      return new Response("Not found", {
        status: 404,
        headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" },
      });
    }
    return new Response(new Uint8Array(media.bytes), {
      status: 200,
      headers: {
        "Content-Type": media.mimeType,
        "Cache-Control": "public, max-age=0, must-revalidate",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return new Response("Unavailable", { status: 500, headers: { "Cache-Control": "no-store" } });
  }
}
