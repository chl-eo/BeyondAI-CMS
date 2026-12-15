import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Homepage } from "@/components/homepage";
import { parsePreviewVersion } from "@/features/homepage/revision";
import { requireStaffPermission } from "@/server/auth/session";
import { getDatabase } from "@/server/db";
import { readHomepagePreview } from "@/server/homepage/preview";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function PreviewContent({ params, searchParams }: {
  params: Promise<{ revisionId: string }>;
  searchParams: Promise<{ version?: string | string[] }>;
}) {
  await requireStaffPermission("homepage", "preview");
  const { revisionId } = await params;
  const preview = await readHomepagePreview(getDatabase(), revisionId, parsePreviewVersion((await searchParams).version));
  if (!preview) notFound();
  return <Homepage name={preview.name} headline={preview.revision.headline} content={preview.revision.content} isPreview />;
}
