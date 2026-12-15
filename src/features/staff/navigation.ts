import { canPerform, type Resource } from "../auth/permissions";
import type { StaffRole } from "../auth/roles";

export type NavigationItem = { label: string; href: string | null };

export function staffHome(role: StaffRole) {
  return role === "EDITOR" ? "/staff/editor" : "/staff/reviewer";
}

export function staffNavigation(role: StaffRole): NavigationItem[] {
  const candidates: { label: string; resource: Resource; action: string }[] = [
    { label: "Homepage", resource: "homepage", action: "edit" },
    { label: "Review queue", resource: "reviews", action: "read" },
    { label: "Approved releases", resource: "publishing", action: "read" },
    { label: "Announcements", resource: "announcements", action: "read" },
    { label: "Inbox", resource: "inquiries", action: "read" },
    { label: "History", resource: "history", action: "read" },
  ];
  return [
    { label: "Dashboard", href: staffHome(role) },
    ...candidates.filter(item => canPerform(role, item.resource, item.action))
      .map(item => ({ label: item.label, href: item.label === "Homepage" ? "/staff/homepage" : null })),
  ];
}
