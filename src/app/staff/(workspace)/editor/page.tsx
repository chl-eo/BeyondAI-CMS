import Link from "next/link";
import { DashboardHeader, DashboardSection, LiveHomepage } from "@/components/staff/dashboard";
import { StatusPill, toneForStatus } from "@/components/staff/status-pill";
import { SubmittedRevision } from "@/components/staff/submitted-revision";
import { announcementStatusLabel } from "@/features/announcements/rules";
import { staffRoleLabel } from "@/features/auth/roles";
import { readStaffAnnouncements } from "@/server/announcements/service";
import { requireStaffPermission } from "@/server/auth/session";
import { getDatabase } from "@/server/db";
import { readCurrentHomepageRevision } from "@/server/homepage/preview";
import { readHomepageDrafts, readLiveRevision } from "@/server/staff/dashboard";

export const dynamic = "force-dynamic";

export default async function EditorDashboard() {
  const session = await requireStaffPermission("editorDashboard", "read");
  const database = getDatabase();
  const [drafts, live, current, announcements, unhandledInquiries] = await Promise.all([
    readHomepageDrafts(database),
    readLiveRevision(database),
    readCurrentHomepageRevision(database),
    readStaffAnnouncements(database),
    database.inquiry.count({ where: { siteId: "main", handled: false } }),
  ]);

  return (
    <>
      <DashboardHeader
        title="Editor dashboard"
        section="Content"
        name={session.user.name}
        role={staffRoleLabel(session.user.role)}
      />

      {/* 3 Monochrome KPI Cards */}
      <div className="mt-6 grid gap-4 sm:grid-cols-3">
        <Link
          href="/staff/homepage"
          className="group rounded-2xl border border-[#E4E7EC] bg-white p-5 shadow-[0_2px_12px_rgba(15,34,61,0.04)] transition hover:border-[#CBD2DC]"
        >
          <div className="flex items-center gap-3.5">
            <span
              aria-hidden="true"
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[11px] bg-[#F1F3F6] text-[#334155]"
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
                <path
                  d="M4 11l8-6 8 6v8a1 1 0 0 1-1 1h-4v-5h-6v5H5a1 1 0 0 1-1-1v-8z"
                  stroke="currentColor"
                  strokeWidth="1.75"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </span>
            <div>
              <p className="text-xs font-medium text-[#697586]">Homepage drafts</p>
              <p className="mt-0.5 font-display text-2xl font-bold text-[#162032]">{drafts.length}</p>
            </div>
          </div>
          <p className="mt-3 text-xs text-[#697586]">Open 7-section homepage editor</p>
        </Link>

        <Link
          href="/staff/announcements"
          className="group rounded-2xl border border-[#E4E7EC] bg-white p-5 shadow-[0_2px_12px_rgba(15,34,61,0.04)] transition hover:border-[#CBD2DC]"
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
              <p className="text-xs font-medium text-[#697586]">Announcements</p>
              <p className="mt-0.5 font-display text-2xl font-bold text-[#162032]">{announcements.length}</p>
            </div>
          </div>
          <p className="mt-3 text-xs text-[#697586]">Up to 5 live shown on homepage</p>
        </Link>

        <Link
          href="/staff/inbox"
          className="group rounded-2xl border border-[#E4E7EC] bg-white p-5 shadow-[0_2px_12px_rgba(15,34,61,0.04)] transition hover:border-[#CBD2DC]"
        >
          <div className="flex items-center gap-3.5">
            <span
              aria-hidden="true"
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[11px] bg-[#F1F3F6] text-[#334155]"
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
                <path
                  d="M4 8l8 5 8-5M5 6h14a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1z"
                  stroke="currentColor"
                  strokeWidth="1.75"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </span>
            <div>
              <p className="text-xs font-medium text-[#697586]">New inquiries</p>
              <p className="mt-0.5 font-display text-2xl font-bold text-[#162032]">{unhandledInquiries}</p>
            </div>
          </div>
          <p className="mt-3 text-xs text-[#697586]">Editor-only private family questions</p>
        </Link>
      </div>

      <DashboardSection title="Continue editing">
        <div className="rounded-2xl border border-[#E4E7EC] bg-white p-5 shadow-[0_2px_12px_rgba(15,34,61,0.04)]">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-[#4B5565]">Active homepage draft revisions</p>
            <Link
              href="/staff/homepage"
              className="rounded-[10px] bg-[#1E3A5F] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-[#152B47]"
            >
              Open homepage
            </Link>
          </div>
          {drafts.length ? (
            <ul className="grid gap-2.5">
              {drafts.map(draft => (
                <li
                  key={draft.id}
                  className="flex flex-wrap items-center justify-between gap-4 rounded-[10px] border border-[#E4E7EC] bg-[#F7F8FA] p-4"
                >
                  <div className="min-w-0 flex-1 basis-52">
                    <h3 className="text-sm font-semibold text-[#162032]">
                      Homepage · Revision {draft.number}
                      {draft.restoredFromNumber ? ` (reverted from Revision ${draft.restoredFromNumber})` : ""}
                    </h3>
                    <p className="mt-0.5 wrap-anywhere text-xs text-[#697586]">{draft.headline}</p>
                    {draft.revertNote && (
                      <p className="mt-2 rounded-[8px] border border-[#863846]/25 bg-[#F7ECEE]/55 px-3 py-2 text-xs text-[#863846]">
                        <strong>Sent back by {draft.revertNote.actorName}:</strong> {draft.revertNote.reason}
                      </p>
                    )}
                  </div>
                  <StatusPill label="Draft" tone="draft" />
                </li>
              ))}
            </ul>
          ) : (
            <p className="rounded-[10px] border border-[#E4E7EC] bg-[#F7F8FA] p-4 text-sm text-[#697586]">
              No homepage drafts.
            </p>
          )}
        </div>
      </DashboardSection>

      {current?.status === "CHANGES_REQUESTED" && (
        <DashboardSection title="Changes requested">
          <SubmittedRevision revision={current} actionHref="/staff/homepage" actionLabel="Revise in homepage editor" />
        </DashboardSection>
      )}
      {current?.status === "IN_REVIEW" && (
        <DashboardSection title="Awaiting review">
          <SubmittedRevision revision={current} />
        </DashboardSection>
      )}
      {current?.status === "APPROVED" && (
        <DashboardSection title="Approved for release">
          <SubmittedRevision revision={current} actionHref="/staff/history" actionLabel="View history" />
        </DashboardSection>
      )}

      <DashboardSection title="Announcements">
        <div className="rounded-2xl border border-[#E4E7EC] bg-white p-5 shadow-[0_2px_12px_rgba(15,34,61,0.04)]">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-[#4B5565]">Current announcement drafts, reviews, and live notices</p>
            <Link
              href="/staff/announcements"
              className="rounded-[10px] border border-[#CBD2DC] bg-white px-3.5 py-2 text-xs font-semibold text-[#162032] transition hover:bg-[#F7F8FA]"
            >
              Open announcements
            </Link>
          </div>
          {announcements.length ? (
            <ul className="grid gap-2.5">
              {announcements.map(item => {
                const isLive = item.liveRevisionId === item.latest.id;
                const statusText = isLive ? "Live" : announcementStatusLabel(item.latest.status, false);
                return (
                  <li
                    key={item.id}
                    className="flex flex-wrap items-start justify-between gap-4 rounded-[10px] border border-[#E4E7EC] bg-[#F7F8FA] p-4"
                  >
                    <div className="min-w-0 flex-1 basis-52">
                      <h3 className="text-sm font-semibold text-[#162032]">
                        <Link href="/staff/announcements" className="hover:underline">
                          {item.latest.title}
                        </Link>
                      </h3>
                      <p className="mt-1 wrap-anywhere text-xs text-[#697586]">{item.latest.summary}</p>
                      {item.latest.feedback && (
                        <p className="mt-2 text-xs font-medium text-[#863846]">
                          Feedback: {item.latest.feedback.reason}
                        </p>
                      )}
                      {item.latest.revertNote && (
                        <p className="mt-2 rounded-[8px] border border-[#863846]/25 bg-[#F7ECEE]/55 px-3 py-2 text-xs text-[#863846]">
                          <strong>Sent back by {item.latest.revertNote.actorName}:</strong> {item.latest.revertNote.reason}
                        </p>
                      )}
                    </div>
                    <StatusPill label={statusText} tone={toneForStatus(item.latest.status, isLive)} />
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="rounded-[10px] border border-[#E4E7EC] bg-[#F7F8FA] p-4 text-sm text-[#697586]">
              No announcements yet.
            </p>
          )}
        </div>
      </DashboardSection>

      <LiveHomepage revision={live} />
      <p className="mt-4 text-xs text-[#697586]">Saving a draft keeps the live homepage unchanged.</p>
    </>
  );
}
