import Link from "next/link";
import { notFound } from "next/navigation";
import { getDatabase } from "@/server/db";
import { readPublicAnnouncementById } from "@/server/announcements/service";

export const dynamic = "force-dynamic";

export default async function AnnouncementDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const announcement = await readPublicAnnouncementById(getDatabase(), id);
  if (!announcement) notFound();

  return (
    <main className="mx-auto max-w-3xl px-6 py-16 sm:px-10">
      <Link href="/" className="text-sm font-semibold underline">Back to Mindspire University</Link>
      <p className="mt-6 text-xs font-semibold uppercase tracking-wide text-neutral-600">
        Announcement · Published{" "}
        <time dateTime={announcement.publishedAt}>
          {new Date(announcement.publishedAt).toLocaleString("en-SG", {
            timeZone: "Asia/Singapore",
            dateStyle: "medium",
            timeStyle: "short",
          })}{" "}
          SGT
        </time>
      </p>
      <h1 className="mt-3 text-3xl font-semibold tracking-tight">{announcement.title}</h1>
      <p className="mt-5 whitespace-pre-wrap wrap-anywhere text-base text-neutral-800">{announcement.summary}</p>
    </main>
  );
}
