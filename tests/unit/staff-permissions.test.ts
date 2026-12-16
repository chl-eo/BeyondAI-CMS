import { expect, test } from "vitest";
import { canPerform } from "@/features/auth/permissions";
import { staffHome, staffNavigation } from "@/features/staff/navigation";

test.each([
  ["workspace", "read", true, true],
  ["editorDashboard", "read", true, false],
  ["reviewerDashboard", "read", false, true],
  ["homepage", "edit", true, false],
  ["homepage", "preview", true, true],
  ["homepage", "submit", true, false],
  ["reviews", "read", false, true],
  ["reviews", "requestChanges", false, true],
  ["reviews", "approve", false, true],
  ["publishing", "read", false, true],
  ["publishing", "publish", false, true],
  ["announcements", "edit", true, false],
  ["announcements", "submit", true, false],
  ["announcements", "approve", false, true],
  ["announcements", "publish", false, true],
  ["announcements", "withdraw", false, true],
  ["inquiries", "read", true, false],
  ["inquiries", "handle", true, false],
  ["history", "read", true, true],
  ["history", "restore", true, false],
  ["history", "revert", false, true],
] as const)("%s / %s respects the two-account release policy", (resource, action, editor, reviewer) => {
  expect(canPerform("EDITOR", resource, action)).toBe(editor);
  expect(canPerform("REVIEWER", resource, action)).toBe(reviewer);
  expect(canPerform(undefined, resource, action)).toBe(false);
});

test("unrecognized roles, resources and operations have no grants", () => {
  for (const role of [undefined, null, "", "VISITOR", "ADMIN", "editor"]) {
    expect(canPerform(role, "workspace", "read")).toBe(false);
  }
  for (const role of ["EDITOR", "REVIEWER"]) {
    expect(canPerform(role, "users", "edit")).toBe(false);
    expect(canPerform(role, "homepage", "delete")).toBe(false);
    expect(canPerform(role, "toString", "read")).toBe(false);
    expect(canPerform(role, "workspace", "constructor")).toBe(false);
  }
});

test("each role has its own landing page and only permitted menu destinations", () => {
  expect(staffHome("EDITOR")).toBe("/staff/editor");
  expect(staffHome("REVIEWER")).toBe("/staff/reviewer");
  const editor = staffNavigation("EDITOR");
  const reviewer = staffNavigation("REVIEWER");
  expect(editor).toEqual([
    { label: "Dashboard", href: "/staff/editor" },
    { label: "Homepage", href: "/staff/homepage" },
    { label: "Announcements", href: "/staff/announcements" },
    { label: "Inbox", href: "/staff/inbox" },
    { label: "History", href: "/staff/history" },
  ]);
  expect(reviewer).toEqual([
    { label: "Dashboard", href: "/staff/reviewer" },
    { label: "Review queue", href: "/staff/reviews" },
    { label: "Approved releases", href: "/staff/releases" },
    { label: "Announcements", href: "/staff/announcements" },
    { label: "History", href: "/staff/history" },
  ]);
});
