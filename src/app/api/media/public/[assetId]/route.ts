import { getDatabase } from "@/server/db";
import { handlePublicMediaRead } from "@/server/media/handler";
import { readPublicLiveMedia } from "@/server/media/storage";

export async function GET(_request: Request, context: { params: Promise<{ assetId: string }> }) {
  const { assetId } = await context.params;
  return handlePublicMediaRead(() => readPublicLiveMedia(getDatabase(), assetId));
}
