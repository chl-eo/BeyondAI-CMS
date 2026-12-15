import { DashboardHeader } from "@/components/staff/dashboard";
import { HistoryView } from "@/components/staff/history-view";
import { canPerform } from "@/features/auth/permissions";
import { staffRoleLabel } from "@/features/auth/roles";
import { requireStaffPermission } from "@/server/auth/session";
import { getDatabase } from "@/server/db";
import { readHomepageHistory } from "@/server/homepage/history";

export const dynamic = "force-dynamic";

export default async function HistoryPage() {
  const session = await requireStaffPermission("history", "read");
  const data = await readHomepageHistory(getDatabase());

  return (
    <>
      <DashboardHeader
        title="History"
        section="Audit"
        name={session.user.name}
        role={staffRoleLabel(session.user.role)}
      />
      <HistoryView
        initialData={data}
        canRestore={canPerform(session.user.role, "history", "restore")}
      />
    </>
  );
}
