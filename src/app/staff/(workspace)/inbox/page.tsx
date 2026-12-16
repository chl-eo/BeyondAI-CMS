import { DashboardHeader } from "@/components/staff/dashboard";
import { InboxScreen } from "@/components/staff/inbox-screen";
import { staffRoleLabel } from "@/features/auth/roles";
import { requireStaffPermission } from "@/server/auth/session";
import { getDatabase } from "@/server/db";
import { readInquiryList } from "@/server/inquiries/inbox";

export const dynamic = "force-dynamic";

export default async function InboxPage() {
  const session = await requireStaffPermission("inquiries", "read");
  const inquiries = await readInquiryList(getDatabase());

  return (
    <>
      <DashboardHeader
        title="Inquiry inbox"
        section="Admissions"
        name={session.user.name}
        role={staffRoleLabel(session.user.role)}
      />
      <InboxScreen initialItems={inquiries} />
    </>
  );
}
