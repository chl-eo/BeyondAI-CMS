import Link from "next/link";
import { notFound } from "next/navigation";
import { AnnouncementBody } from "@/components/announcement-body";
import { hasAnnouncementFullContent } from "@/features/announcements/rich-text";
import { getDatabase } from "@/server/db";
import { readPublicAnnouncementById } from "@/server/announcements/service";

export const dynamic = "force-dynamic";

export default async function AnnouncementDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const announcement = await readPublicAnnouncementById(getDatabase(), id);
  if (!announcement) notFound();

  return (
    <div className="min-h-dvh bg-[#EEF5FC] text-[#0F223D]">
      <header className="bg-[#0B1E38] text-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-6 py-4 sm:px-10">
          <Link href="/" className="inline-flex items-center gap-2.5 font-display text-base font-bold tracking-tight text-white">
            <span
              aria-hidden="true"
              className="inline-flex h-8 w-8 items-center justify-center rounded-[9px] bg-white/15 ring-1 ring-white/25"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
                <path
                  d="M5 18V6L12 12L19 6V18"
                  stroke="#FFFFFF"
                  strokeWidth="2.3"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </span>
            <span>Mindspire University</span>
          </Link>
          <Link
            href="/"
            className="rounded-full border border-white/25 bg-white/10 px-4 py-1.5 text-sm font-semibold text-sky-100 transition hover:bg-white/20 hover:text-white"
          >
            Back to Mindspire University
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-6 py-12 sm:px-10 sm:py-16">
        <article className="rounded-[20px] border border-[#E4EAF2] bg-white p-7 shadow-[0_2px_12px_rgba(15,34,61,0.06)] sm:p-10">
          <p className="inline-flex items-center rounded-full bg-[#DCFCE7] px-3.5 py-1 text-xs font-semibold text-[#166534]">
            Announcement · Published{" "}
            <time dateTime={announcement.publishedAt} className="ml-1">
              {new Date(announcement.publishedAt).toLocaleString("en-SG", {
                timeZone: "Asia/Singapore",
                dateStyle: "medium",
                timeStyle: "short",
              })}{" "}
              SGT
            </time>
          </p>
          <h1 className="mt-4 font-display text-3xl font-bold tracking-tight text-[#0F223D] sm:text-4xl">
            {announcement.title}
          </h1>
          <p className="mt-5 rounded-2xl border border-[#E4EAF2] bg-[#EEF5FC]/70 px-5 py-4 whitespace-pre-wrap wrap-anywhere text-base font-medium leading-relaxed text-[#0F223D]">
            {announcement.summary}
          </p>
          {hasAnnouncementFullContent(announcement.fullContent) && (
            <div className="mt-7 border-t border-[#E4EAF2] pt-6">
              <AnnouncementBody html={announcement.fullContent} mode="public" />
            </div>
          )}
          <div className="mt-8 border-t border-[#E4EAF2] pt-6">
            <Link
              href="/#admissions"
              className="inline-flex items-center justify-center rounded-full bg-[#1D6CE0] px-6 py-3 text-sm font-semibold text-white transition hover:bg-[#1557BA]"
            >
              Have a question? Contact admissions
            </Link>
          </div>
        </article>
      </main>
    </div>
  );
}
