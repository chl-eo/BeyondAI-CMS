import Link from "next/link";
import { DashboardHeader, DashboardSection, LiveHomepage } from "@/components/staff/dashboard";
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
      <DashboardHeader title="Reviewer dashboard" section="Publishing"
        name={session.user.name} role={staffRoleLabel(session.user.role)} />
      <div className="mt-8 grid gap-4 sm:grid-cols-3">
        <Link href="/staff/reviews" className="block bg-neutral-100 p-4 hover:bg-neutral-200">
          <p className="text-sm font-medium text-neutral-600">Pending reviews</p>
          <p className="mt-1 text-3xl font-semibold">{(current?.status === "IN_REVIEW" ? 1 : 0) + reviewNotices.length}</p>
        </Link>
        <Link href="/staff/releases" className="block bg-neutral-100 p-4 hover:bg-neutral-200">
          <p className="text-sm font-medium text-neutral-600">Approved releases</p>
          <p className="mt-1 text-3xl font-semibold">{(current?.status === "APPROVED" ? 1 : 0) + approvedNotices.length}</p>
        </Link>
        <Link href="/staff/announcements" className="block bg-neutral-100 p-4 hover:bg-neutral-200">
          <p className="text-sm font-medium text-neutral-600">Live notices</p>
          <p className="mt-1 text-3xl font-semibold">{liveNotices.length}</p>
        </Link>
      </div>
      <DashboardSection title="Review queue">
        <div className="space-y-3">
          {current?.status === "IN_REVIEW" && (
            <SubmittedRevision revision={current} actionHref="/staff/reviews" actionLabel="Open Review queue" />
          )}
          {reviewNotices.map(notice => (
            <article key={notice.id} className="flex flex-wrap items-start justify-between gap-4 border border-neutral-400 p-4">
              <div className="min-w-0 flex-1 basis-52">
                <p className="text-xs font-semibold uppercase tracking-wide text-neutral-600">Announcement · Revision {notice.latest.number}</p>
                <h3 className="mt-1 font-semibold">
                  <Link href="/staff/announcements" className="underline">{notice.latest.title}</Link>
                </h3>
                <p className="mt-1 wrap-anywhere text-sm text-neutral-600">{notice.latest.summary}</p>
              </div>
              <Link href="/staff/announcements" className="bg-neutral-900 px-4 py-2 text-sm font-semibold text-white">
                Review in Announcements
              </Link>
            </article>
          ))}
          {current?.status !== "IN_REVIEW" && reviewNotices.length === 0 && (
            <p className="border border-neutral-300 p-4 text-neutral-600">No revisions awaiting review.</p>
          )}
        </div>
      </DashboardSection>
      <DashboardSection title="Approved releases">
        <div className="space-y-3">
          {current?.status === "APPROVED" && (
            <SubmittedRevision revision={current} actionHref="/staff/releases" actionLabel="Open Approved releases" />
          )}
          {approvedNotices.map(notice => (
            <article key={notice.id} className="flex flex-wrap items-start justify-between gap-4 border border-neutral-400 p-4">
              <div className="min-w-0 flex-1 basis-52">
                <p className="text-xs font-semibold uppercase tracking-wide text-neutral-600">Announcement · Approved</p>
                <h3 className="mt-1 font-semibold">
                  <Link href="/staff/announcements" className="underline">{notice.latest.title}</Link>
                </h3>
                <p className="mt-1 wrap-anywhere text-sm text-neutral-600">{notice.latest.summary}</p>
              </div>
              <Link href="/staff/announcements" className="bg-neutral-900 px-4 py-2 text-sm font-semibold text-white">
                Publish in Announcements
              </Link>
            </article>
          ))}
          {current?.status !== "APPROVED" && approvedNotices.length === 0 && (
            <p className="border border-neutral-300 p-4 text-neutral-600">No approved revisions awaiting release.</p>
          )}
        </div>
      </DashboardSection>
      <LiveHomepage revision={live} />
      <p className="mt-4 text-sm text-neutral-600">Approval and publication are separate decisions. Approval keeps the live homepage unchanged.</p>
    </>
  );
}
