import { isStaffRole, type StaffRole } from "./roles";

export type Resource =
  | "workspace" | "editorDashboard" | "reviewerDashboard" | "homepage"
  | "announcements" | "reviews" | "publishing" | "inquiries" | "history";
export type Action =
  | "read" | "edit" | "preview" | "submit" | "requestChanges"
  | "approve" | "publish" | "withdraw" | "restore" | "revert" | "handle";

type Grant = { resource: Resource; actions: readonly Action[] };

const grants: Record<StaffRole, readonly Grant[]> = {
  EDITOR: [
    { resource: "workspace", actions: ["read"] },
    { resource: "editorDashboard", actions: ["read"] },
    { resource: "homepage", actions: ["read", "edit", "preview", "submit"] },
    { resource: "announcements", actions: ["read", "edit", "submit"] },
    { resource: "inquiries", actions: ["read", "handle"] },
    { resource: "history", actions: ["read", "restore"] },
  ],
  REVIEWER: [
    { resource: "workspace", actions: ["read"] },
    { resource: "reviewerDashboard", actions: ["read"] },
    { resource: "homepage", actions: ["read", "preview"] },
    { resource: "announcements", actions: ["read", "requestChanges", "approve", "publish", "withdraw"] },
    { resource: "reviews", actions: ["read", "requestChanges", "approve"] },
    { resource: "publishing", actions: ["read", "publish"] },
    { resource: "history", actions: ["read", "revert"] },
  ],
};

export function canPerform(role: unknown, resource: string, action: string) {
  return isStaffRole(role) && grants[role].some(grant =>
    grant.resource === resource && grant.actions.some(allowed => allowed === action),
  );
}
