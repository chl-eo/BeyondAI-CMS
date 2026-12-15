export const staffRoles = ["EDITOR", "REVIEWER"] as const;
export type StaffRole = typeof staffRoles[number];

export function isStaffRole(value: unknown): value is StaffRole {
  return value === "EDITOR" || value === "REVIEWER";
}

export function staffRoleLabel(role: StaffRole) {
  return role === "EDITOR" ? "Editor" : "Reviewer and publisher";
}
