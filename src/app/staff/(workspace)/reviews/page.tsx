import { DashboardHeader } from "@/components/staff/dashboard";
import { ReviewQueueScreen } from "@/components/staff/review-queue";
import { staffRoleLabel } from "@/features/auth/roles";
import { readStaffAnnouncements } from "@/server/announcements/service";
import { requireStaffPermission } from "@/server/auth/session";
import { getDatabase } from "@/server/db";
import { readReviewQueue } from "@/server/homepage/review";

export const dynamic = "force-dynamic";

export default async function ReviewsPage() {
  const session = await requireStaffPermission("reviews", "read");
  const database = getDatabase();
  const [data, announcements] = await Promise.all([
    readReviewQueue(database),
    readStaffAnnouncements(database),
  ]);
  const pendingAnnouncements = announcements.filter(item => item.latest.status === "IN_REVIEW");

  return (
    <>
      <DashboardHeader
        title="Review queue"
        section="Publishing"
        name={session.user.name}
        role={staffRoleLabel(session.user.role)}
      />
      <ReviewQueueScreen initialData={data} pendingAnnouncements={pendingAnnouncements} />
    </>
  );
}
