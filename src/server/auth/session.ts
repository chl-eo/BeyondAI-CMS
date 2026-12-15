import "server-only";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import type { Resource, Action } from "@/features/auth/permissions";
import { staffHome } from "@/features/staff/navigation";
import { authorizeStaff, StaffAccessError } from "./authorize";
import { getAuth } from "./index";

export async function requireStaff() {
  return requireStaffPermission("workspace", "read");
}

export async function requireStaffPermission(resource: Resource, action: Action) {
  try {
    return await authorizeStaff(getAuth(), await headers(), resource, action);
  } catch (error) {
    if (error instanceof StaffAccessError) {
      if (error.role) redirect(staffHome(error.role));
      redirect("/staff/sign-in");
    }
    throw error;
  }
}
