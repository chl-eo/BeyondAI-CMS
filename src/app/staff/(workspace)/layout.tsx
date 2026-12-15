import type { ReactNode } from "react";
import { StaffShell } from "@/components/staff/shell";
import { requireStaff } from "@/server/auth/session";

export default async function WorkspaceLayout({ children }: { children: ReactNode }) {
  const session = await requireStaff();
  return <StaffShell name={session.user.name} role={session.user.role}>{children}</StaffShell>;
}
