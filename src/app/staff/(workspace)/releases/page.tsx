import { DashboardHeader } from "@/components/staff/dashboard";
import { ReleaseQueueScreen } from "@/components/staff/release-queue";
import { staffRoleLabel } from "@/features/auth/roles";
import { readStaffAnnouncements } from "@/server/announcements/service";
import { requireStaffPermission } from "@/server/auth/session";
import { getDatabase } from "@/server/db";
import { readReleaseQueue } from "@/server/homepage/publish";

export const dynamic = "force-dynamic";

export default async function ReleasesPage() {
  const session = await requireStaffPermission("publishing", "read");
  const database = getDatabase();
  const [data, announcements] = await Promise.all([
    readReleaseQueue(database),
    readStaffAnnouncements(database),
  ]);
  const approvedAnnouncements = announcements.filter(item => item.latest.status === "APPROVED");

  return (
    <>
      <DashboardHeader
        title="Approved releases"
        section="Publishing"
        name={session.user.name}
        role={staffRoleLabel(session.user.role)}
      />
      <ReleaseQueueScreen initialData={data} approvedAnnouncements={approvedAnnouncements} />
    </>
  );
}
