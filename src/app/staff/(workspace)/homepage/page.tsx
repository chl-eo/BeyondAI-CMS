import { DashboardHeader, LiveHomepage } from "@/components/staff/dashboard";
import { HeadlineEditor } from "@/components/staff/headline-editor";
import { staffRoleLabel } from "@/features/auth/roles";
import { requireStaffPermission } from "@/server/auth/session";
import { getDatabase } from "@/server/db";
import { readHeadlineDraft } from "@/server/homepage/draft";
import { readLiveRevision } from "@/server/staff/dashboard";
import { readCurrentHomepageRevision } from "@/server/homepage/preview";
import { SubmittedRevision } from "@/components/staff/submitted-revision";

export const dynamic = "force-dynamic";

export default async function HomepageEditor() {
  const session = await requireStaffPermission("homepage", "edit");
  const database = getDatabase();
  const [draft, live, current] = await Promise.all([readHeadlineDraft(database), readLiveRevision(database), readCurrentHomepageRevision(database)]);
  return (
    <>
      <DashboardHeader title="Homepage" section="Content" name={session.user.name} role={staffRoleLabel(session.user.role)} />
      {draft ? <HeadlineEditor initialDraft={draft} /> : current?.status === "IN_REVIEW" ? <div className="mt-8"><SubmittedRevision revision={current} /></div> : (
        <p className="mt-8 border border-neutral-300 p-5">No editable homepage draft is available.</p>
      )}
      <LiveHomepage revision={live} />
    </>
  );
}
