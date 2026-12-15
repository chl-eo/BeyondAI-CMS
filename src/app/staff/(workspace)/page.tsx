import { redirect } from "next/navigation";
import { staffHome } from "@/features/staff/navigation";
import { requireStaff } from "@/server/auth/session";

export const dynamic = "force-dynamic";

export default async function StaffPage() {
  const session = await requireStaff();
  redirect(staffHome(session.user.role));
}
