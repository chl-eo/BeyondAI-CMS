import type { Action, Resource } from "../../features/auth/permissions";
import { canPerform } from "../../features/auth/permissions";
import { isStaffRole, type StaffRole } from "../../features/auth/roles";
import type { StaffAuth } from "./config";

export class StaffAccessError extends Error {
  constructor(public status: 401 | 403, public role?: StaffRole) {
    super("Staff access denied.");
  }
}

export async function authorizeStaff(
  auth: StaffAuth,
  requestHeaders: Headers,
  resource: Resource,
  action: Action,
) {
  const session = await auth.api.getSession({ headers: requestHeaders });
  if (!session || !isStaffRole(session.user.role)) {
    throw new StaffAccessError(401);
  }
  if (!canPerform(session.user.role, resource, action)) {
    throw new StaffAccessError(403, session.user.role);
  }
  return session;
}
