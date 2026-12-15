import type { Metadata } from "next";
import { HomepagePreviewScreen } from "@/components/staff/homepage-preview";
import { parsePreviewVersion } from "@/features/homepage/revision";
import { staffHome } from "@/features/staff/navigation";
import { requireStaffPermission } from "@/server/auth/session";
import { getDatabase } from "@/server/db";
import { readHomepagePreview } from "@/server/homepage/preview";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Private preview | Mindspire University", robots: { index: false, follow: false } };

export default async function PreviewPage({ params, searchParams }: {
  params: Promise<{ revisionId: string }>;
  searchParams: Promise<{ version?: string | string[] }>;
}) {
  const session = await requireStaffPermission("homepage", "preview");
  const { revisionId } = await params;
  const version = parsePreviewVersion((await searchParams).version);
  const preview = await readHomepagePreview(getDatabase(), revisionId, version);
  const returnPath = session.user.role === "EDITOR" ? "/staff/homepage" : staffHome(session.user.role);
  if (!preview) return (
    <main className="mx-auto max-w-2xl space-y-4 p-8">
      <h1 className="text-2xl font-semibold">Preview unavailable</h1>
      <p>This saved revision may have changed. Reopen the homepage editor or dashboard for the latest version.</p>
      <a href={returnPath} className="inline-block underline">Back to workspace</a>
    </main>
  );
  return <HomepagePreviewScreen preview={preview} canSubmit={session.user.role === "EDITOR"} returnPath={returnPath} />;
}
