import Link from "next/link";
import { DashboardHeader, DashboardSection, LiveHomepage } from "@/components/staff/dashboard";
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
      <DashboardHeader title="Editor dashboard" section="Content"
        name={session.user.name} role={staffRoleLabel(session.user.role)} />
      <div className="mt-8 grid gap-4 sm:grid-cols-3">
        <Link href="/staff/homepage" className="block bg-neutral-100 p-4 hover:bg-neutral-200">
          <p className="text-sm font-medium text-neutral-600">Homepage drafts</p>
          <p className="mt-1 text-3xl font-semibold">{drafts.length}</p>
        </Link>
        <Link href="/staff/announcements" className="block bg-neutral-100 p-4 hover:bg-neutral-200">
          <p className="text-sm font-medium text-neutral-600">Announcements</p>
          <p className="mt-1 text-3xl font-semibold">{announcements.length}</p>
        </Link>
        <Link href="/staff/inbox" className="block bg-neutral-100 p-4 hover:bg-neutral-200">
          <p className="text-sm font-medium text-neutral-600">New inquiries</p>
          <p className="mt-1 text-3xl font-semibold">{unhandledInquiries}</p>
        </Link>
      </div>
      <DashboardSection title="Continue editing">
        <Link href="/staff/homepage" className="mb-4 inline-block text-sm font-medium underline">Open homepage</Link>
        {drafts.length ? (
          <ul className="grid gap-3">
            {drafts.map(draft => (
              <li key={draft.id} className="flex flex-wrap items-start justify-between gap-4 border border-neutral-300 p-4">
                <div className="min-w-0 flex-1 basis-52">
                  <h3 className="font-semibold">Homepage · Revision {draft.number}</h3>
                  <p className="mt-1 wrap-anywhere text-neutral-600">{draft.headline}</p>
                </div>
                <span className="bg-neutral-100 px-3 py-2 text-sm font-medium">Draft</span>
              </li>
            ))}
          </ul>
        ) : <p className="border border-neutral-300 p-4 text-neutral-600">No homepage drafts.</p>}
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
        <Link href="/staff/announcements" className="mb-4 inline-block text-sm font-medium underline">Open announcements</Link>
        {announcements.length ? (
          <ul className="grid gap-3">
            {announcements.map(item => {
              const isLive = item.liveRevisionId === item.latest.id;
              const statusText = isLive ? "Live" : announcementStatusLabel(item.latest.status, false);
              return (
                <li key={item.id} className="flex flex-wrap items-start justify-between gap-4 border border-neutral-300 p-4">
                  <div className="min-w-0 flex-1 basis-52">
                    <h3 className="font-semibold">
                      <Link href="/staff/announcements" className="underline">{item.latest.title}</Link>
                    </h3>
                    <p className="mt-1 wrap-anywhere text-sm text-neutral-600">{item.latest.summary}</p>
                    {item.latest.feedback && (
                      <p className="mt-2 text-xs text-neutral-700">Feedback: {item.latest.feedback.reason}</p>
                    )}
                  </div>
                  <span className={`px-3 py-1.5 text-xs font-semibold ${isLive ? "bg-neutral-900 text-white" : "bg-neutral-100 text-neutral-900"}`}>
                    {statusText}
                  </span>
                </li>
              );
            })}
          </ul>
        ) : <p className="border border-neutral-300 p-4 text-neutral-600">No announcements yet.</p>}
      </DashboardSection>
      <LiveHomepage revision={live} />
      <p className="mt-4 text-sm text-neutral-600">Saving a draft keeps the live homepage unchanged.</p>
    </>
  );
}
