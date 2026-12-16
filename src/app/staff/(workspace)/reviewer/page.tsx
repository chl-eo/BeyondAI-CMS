import Link from "next/link";
import { DashboardHeader, DashboardSection, LiveHomepage } from "@/components/staff/dashboard";
import { StatusPill } from "@/components/staff/status-pill";
import { SubmittedRevision } from "@/components/staff/submitted-revision";
import { staffRoleLabel } from "@/features/auth/roles";
import { readStaffAnnouncements } from "@/server/announcements/service";
import { requireStaffPermission } from "@/server/auth/session";
import { getDatabase } from "@/server/db";
import { readCurrentHomepageRevision } from "@/server/homepage/preview";
import { readLiveRevision } from "@/server/staff/dashboard";

export const dynamic = "force-dynamic";

export default async function ReviewerDashboard() {
  const session = await requireStaffPermission("reviewerDashboard", "read");
  const database = getDatabase();
  const [live, current, announcements] = await Promise.all([
    readLiveRevision(database),
    readCurrentHomepageRevision(database),
    readStaffAnnouncements(database),
  ]);

  const reviewNotices = announcements.filter(item => item.latest.status === "IN_REVIEW");
  const approvedNotices = announcements.filter(item => item.latest.status === "APPROVED");
  const liveNotices = announcements.filter(item => item.liveRevisionId !== null);

  return (
    <>
      <DashboardHeader
        title="Reviewer dashboard"
        section="Publishing"
        name={session.user.name}
        role={staffRoleLabel(session.user.role)}
      />

      {/* 3 Monochrome KPI Cards */}
      <div className="mt-6 grid gap-4 sm:grid-cols-3">
        <Link
          href="/staff/reviews"
          className="rounded-2xl border border-[#E4E7EC] bg-white p-5 shadow-[0_2px_12px_rgba(15,34,61,0.04)] transition hover:border-[#CBD2DC]"
        >
          <div className="flex items-center gap-3.5">
            <span
              aria-hidden="true"
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[11px] bg-[#F1F3F6] text-[#334155]"
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
                <path
                  d="M9 12l2 2 4-4m6 2a9 9 0 1 1-18 0 9 9 0 0 1 18 0z"
                  stroke="currentColor"
                  strokeWidth="1.75"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </span>
            <div>
              <p className="text-xs font-medium text-[#697586]">Pending reviews</p>
              <p className="mt-0.5 font-display text-2xl font-bold text-[#162032]">
                {(current?.status === "IN_REVIEW" ? 1 : 0) + reviewNotices.length}
              </p>
            </div>
          </div>
          <p className="mt-3 text-xs text-[#697586]">Homepage and notice submissions</p>
        </Link>

        <Link
          href="/staff/releases"
          className="rounded-2xl border border-[#E4E7EC] bg-white p-5 shadow-[0_2px_12px_rgba(15,34,61,0.04)] transition hover:border-[#CBD2DC]"
        >
          <div className="flex items-center gap-3.5">
            <span
              aria-hidden="true"
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[11px] bg-[#F1F3F6] text-[#334155]"
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
                <path
                  d="M5 12h14M13 6l6 6-6 6"
                  stroke="currentColor"
                  strokeWidth="1.75"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </span>
            <div>
              <p className="text-xs font-medium text-[#697586]">Approved releases</p>
              <p className="mt-0.5 font-display text-2xl font-bold text-[#162032]">
                {(current?.status === "APPROVED" ? 1 : 0) + approvedNotices.length}
              </p>
            </div>
          </div>
          <p className="mt-3 text-xs text-[#697586]">Awaiting explicit Publish now</p>
        </Link>

        <Link
          href="/staff/announcements"
          className="rounded-2xl border border-[#E4E7EC] bg-white p-5 shadow-[0_2px_12px_rgba(15,34,61,0.04)] transition hover:border-[#CBD2DC]"
        >
          <div className="flex items-center gap-3.5">
            <span
              aria-hidden="true"
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[11px] bg-[#F1F3F6] text-[#334155]"
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
                <path
                  d="M7 8h10M7 12h10M7 16h6M5 4h14a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1z"
                  stroke="currentColor"
                  strokeWidth="1.75"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </span>
            <div>
              <p className="text-xs font-medium text-[#697586]">Live notices</p>
              <p className="mt-0.5 font-display text-2xl font-bold text-[#162032]">{liveNotices.length}</p>
            </div>
          </div>
          <p className="mt-3 text-xs text-[#697586]">Newest 3 live on public homepage</p>
        </Link>
      </div>

      <DashboardSection title="Review queue">
        <div className="space-y-3">
          {current?.status === "IN_REVIEW" && (
            <SubmittedRevision revision={current} actionHref="/staff/reviews" actionLabel="Open Review queue" />
          )}
          {reviewNotices.map(notice => (
            <article
              key={notice.id}
              className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#E4E7EC] bg-white p-5 shadow-[0_2px_12px_rgba(15,34,61,0.04)]"
            >
              <div className="min-w-0 flex-1 basis-52">
                <p className="text-xs font-semibold uppercase tracking-wide text-[#697586]">
                  Announcement · Revision {notice.latest.number}
                </p>
                <h3 className="mt-1 font-display text-base font-semibold text-[#162032]">
                  <Link href="/staff/announcements" className="hover:underline">
                    {notice.latest.title}
                  </Link>
                </h3>
                <p className="mt-1 wrap-anywhere text-sm text-[#4B5565]">{notice.latest.summary}</p>
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                <StatusPill label="In review" tone="review" />
                <Link
                  href="/staff/announcements"
                  className="rounded-[10px] bg-[#1E3A5F] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-[#152B47]"
                >
                  Review in Announcements
                </Link>
              </div>
            </article>
          ))}
          {current?.status !== "IN_REVIEW" && reviewNotices.length === 0 && (
            <p className="rounded-2xl border border-[#E4E7EC] bg-white p-5 text-sm text-[#697586]">
              No revisions awaiting review.
            </p>
          )}
        </div>
      </DashboardSection>

      <DashboardSection title="Approved releases">
        <div className="space-y-3">
          {current?.status === "APPROVED" && (
            <SubmittedRevision revision={current} actionHref="/staff/releases" actionLabel="Open Approved releases" />
          )}
          {approvedNotices.map(notice => (
            <article
              key={notice.id}
              className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#E4E7EC] bg-white p-5 shadow-[0_2px_12px_rgba(15,34,61,0.04)]"
            >
              <div className="min-w-0 flex-1 basis-52">
                <p className="text-xs font-semibold uppercase tracking-wide text-[#697586]">
                  Announcement · Approved
                </p>
                <h3 className="mt-1 font-display text-base font-semibold text-[#162032]">
                  <Link href="/staff/announcements" className="hover:underline">
                    {notice.latest.title}
                  </Link>
                </h3>
                <p className="mt-1 wrap-anywhere text-sm text-[#4B5565]">{notice.latest.summary}</p>
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                <StatusPill label="Approved" tone="approved" />
                <Link
                  href="/staff/announcements"
                  className="rounded-[10px] bg-[#1E3A5F] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-[#152B47]"
                >
                  Publish in Announcements
                </Link>
              </div>
            </article>
          ))}
          {current?.status !== "APPROVED" && approvedNotices.length === 0 && (
            <p className="rounded-2xl border border-[#E4E7EC] bg-white p-5 text-sm text-[#697586]">
              No approved revisions awaiting release.
            </p>
          )}
        </div>
      </DashboardSection>

      <LiveHomepage revision={live} />
      <p className="mt-4 text-xs text-[#697586]">
        Approval and publication are separate decisions. Approval keeps the live homepage unchanged.
      </p>
    </>
  );
}
