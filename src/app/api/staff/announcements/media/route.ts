import { getAuth } from "@/server/auth";
import { readAuthEnvironment } from "@/server/auth/environment";
import { getDatabase } from "@/server/db";
import { handlePhotoUpload } from "@/server/media/handler";
import { uploadHomepagePhoto } from "@/server/media/storage";

export function POST(request: Request) {
  const database = getDatabase();
  return handlePhotoUpload(
    getAuth(),
    request,
    readAuthEnvironment(process.env).baseURL,
    {
      upload: (buffer, actor, claimedMimeType) => uploadHomepagePhoto(database, buffer, actor, { claimedMimeType }),
    },
    "announcements",
  );
}
