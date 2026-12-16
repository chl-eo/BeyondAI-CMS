import { getAuth } from "@/server/auth";
import { getDatabase } from "@/server/db";
import { handleStaffMediaRead } from "@/server/media/handler";
import { readStaffMedia } from "@/server/media/storage";

export async function GET(request: Request, context: { params: Promise<{ assetId: string }> }) {
  const { assetId } = await context.params;
  return handleStaffMediaRead(getAuth(), request, () => readStaffMedia(getDatabase(), assetId));
}
