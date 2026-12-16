import { DashboardHeader } from "@/components/staff/dashboard";
import { AnnouncementsScreen } from "@/components/staff/announcements-screen";
import { canPerform } from "@/features/auth/permissions";
import { staffRoleLabel } from "@/features/auth/roles";
import { readStaffAnnouncements } from "@/server/announcements/service";
import { requireStaffPermission } from "@/server/auth/session";
import { getDatabase } from "@/server/db";

export const dynamic = "force-dynamic";

export default async function AnnouncementsPage() {
  const session = await requireStaffPermission("announcements", "read");
  const items = await readStaffAnnouncements(getDatabase());

  return (
    <>
      <DashboardHeader
        title="Announcements"
        section="Editorial"
        name={session.user.name}
        role={staffRoleLabel(session.user.role)}
      />
      <AnnouncementsScreen
        items={items}
        canEdit={canPerform(session.user.role, "announcements", "edit")}
        canReview={canPerform(session.user.role, "announcements", "approve")}
      />
    </>
  );
}
