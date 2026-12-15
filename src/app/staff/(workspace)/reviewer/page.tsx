import { DashboardHeader, DashboardSection, LiveHomepage } from "@/components/staff/dashboard";
import { SubmittedRevision } from "@/components/staff/submitted-revision";
import { staffRoleLabel } from "@/features/auth/roles";
import { requireStaffPermission } from "@/server/auth/session";
import { getDatabase } from "@/server/db";
import { readCurrentHomepageRevision } from "@/server/homepage/preview";
import { readLiveRevision } from "@/server/staff/dashboard";

export const dynamic = "force-dynamic";

export default async function ReviewerDashboard() {
  const session = await requireStaffPermission("reviewerDashboard", "read");
  const database = getDatabase();
  const [live, current] = await Promise.all([readLiveRevision(database), readCurrentHomepageRevision(database)]);

  return (
    <>
      <DashboardHeader title="Reviewer dashboard" section="Publishing"
        name={session.user.name} role={staffRoleLabel(session.user.role)} />
      <DashboardSection title="Review queue">
        {current?.status === "IN_REVIEW" ? (
          <SubmittedRevision revision={current} actionHref="/staff/reviews" actionLabel="Open Review queue" />
        ) : <p className="border border-neutral-300 p-4 text-neutral-600">No revisions awaiting review.</p>}
      </DashboardSection>
      <DashboardSection title="Approved releases">
        {current?.status === "APPROVED" ? (
          <SubmittedRevision revision={current} actionHref="/staff/releases" actionLabel="Open Approved releases" />
        ) : <p className="border border-neutral-300 p-4 text-neutral-600">No approved revisions awaiting release.</p>}
      </DashboardSection>
      <LiveHomepage revision={live} />
      <p className="mt-4 text-sm text-neutral-600">Approval and publication are separate decisions. Approval keeps the live homepage unchanged.</p>
    </>
  );
}
