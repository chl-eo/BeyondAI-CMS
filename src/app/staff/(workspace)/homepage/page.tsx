import { DashboardHeader, LiveHomepage } from "@/components/staff/dashboard";
import { HeadlineEditor } from "@/components/staff/headline-editor";
import { StartDraftButton } from "@/components/staff/start-draft-button";
import { SubmittedRevision } from "@/components/staff/submitted-revision";
import { staffRoleLabel } from "@/features/auth/roles";
import { requireStaffPermission } from "@/server/auth/session";
import { getDatabase } from "@/server/db";
import { readHeadlineDraft } from "@/server/homepage/draft";
import { readCurrentHomepageRevision } from "@/server/homepage/preview";
import { readLiveRevision } from "@/server/staff/dashboard";

export const dynamic = "force-dynamic";

export default async function HomepageEditor() {
  const session = await requireStaffPermission("homepage", "edit");
  const database = getDatabase();
  const [draft, live, current] = await Promise.all([
    readHeadlineDraft(database),
    readLiveRevision(database),
    readCurrentHomepageRevision(database),
  ]);

  return (
    <>
      <DashboardHeader
        title="Homepage"
        section="Content"
        name={session.user.name}
        role={staffRoleLabel(session.user.role)}
      />
      {draft ? (
        <HeadlineEditor initialDraft={draft} />
      ) : current && (current.status === "IN_REVIEW" || current.status === "APPROVED") ? (
        <div className="mt-6 space-y-4">
          <SubmittedRevision revision={current} />
          <div className="rounded-2xl border border-[#E4E7EC] bg-white p-5 shadow-[0_2px_12px_rgba(15,34,61,0.04)]">
            <p className="mb-3 text-sm text-[#4B5565]">
              Need to make changes now? Starting a replacement draft marks Revision {current.number} as Replaced and invalidates its pending review or approval.
            </p>
            <StartDraftButton
              label="Start replacement draft"
              replacePending
              confirmMessage={`Replace Revision ${current.number} and start a new draft? Its pending review or approval will be invalidated.`}
            />
          </div>
        </div>
      ) : current?.status === "CHANGES_REQUESTED" ? (
        <div className="mt-6 space-y-4">
          <SubmittedRevision revision={current} />
          <div className="rounded-2xl border border-[#E4E7EC] bg-white p-5 shadow-[0_2px_12px_rgba(15,34,61,0.04)]">
            <p className="mb-3 text-sm text-[#4B5565]">
              Revision {current.number} stays preserved in history. Start a revised draft to address the feedback and resubmit.
            </p>
            <StartDraftButton label="Start revised draft" />
          </div>
        </div>
      ) : (
        <div className="mt-6 space-y-4 rounded-2xl border border-[#E4E7EC] bg-white p-6 shadow-[0_2px_12px_rgba(15,34,61,0.04)]">
          <p className="text-sm text-[#4B5565]">
            No editable homepage draft is currently open. Start a new draft copied from the latest revision.
          </p>
          <StartDraftButton label="Start new draft" />
        </div>
      )}
      <LiveHomepage revision={live} />
    </>
  );
}
