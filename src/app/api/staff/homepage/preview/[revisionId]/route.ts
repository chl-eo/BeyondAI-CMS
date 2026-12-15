import { parsePreviewVersion } from "@/features/homepage/revision";
import { getAuth } from "@/server/auth";
import { getDatabase } from "@/server/db";
import { readHomepagePreview } from "@/server/homepage/preview";
import { handleHomepagePreview } from "@/server/homepage/review-handler";

export async function GET(request: Request, context: { params: Promise<{ revisionId: string }> }) {
  const { revisionId } = await context.params;
  const versions = new URL(request.url).searchParams.getAll("version");
  const version = parsePreviewVersion(versions.length === 1 ? versions[0] : undefined);
  return handleHomepagePreview(getAuth(), request, () => readHomepagePreview(getDatabase(), revisionId, version));
}
