import { DashboardHeader } from "@/components/staff/dashboard";
import { ReviewQueueScreen } from "@/components/staff/review-queue";
import { staffRoleLabel } from "@/features/auth/roles";
import { requireStaffPermission } from "@/server/auth/session";
import { getDatabase } from "@/server/db";
import { readReviewQueue } from "@/server/homepage/review";

export const dynamic = "force-dynamic";

export default async function ReviewsPage() {
  const session = await requireStaffPermission("reviews", "read");
  const data = await readReviewQueue(getDatabase());

  return (
    <>
      <DashboardHeader
        title="Review queue"
        section="Publishing"
        name={session.user.name}
        role={staffRoleLabel(session.user.role)}
      />
      <ReviewQueueScreen initialData={data} />
    </>
  );
}
