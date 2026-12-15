import Link from "next/link";
import type { ReactNode } from "react";
import { staffRoleLabel, type StaffRole } from "@/features/auth/roles";
import { staffNavigation } from "@/features/staff/navigation";
import { StaffNavigation } from "./navigation";
import { MobileStaffMenu } from "./mobile-menu";
import { SignOutButton } from "./sign-out-button";

export function StaffShell({ name, role, children }: {
  name: string;
  role: StaffRole;
  children: ReactNode;
}) {
  const items = staffNavigation(role);
  const roleLabel = staffRoleLabel(role);
  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[260px_minmax(0,1fr)]">
      <a href="#staff-content" className="sr-only focus:not-sr-only focus:absolute focus:z-20 focus:bg-white focus:p-4">
        Skip to content
      </a>
      <aside className="sticky top-0 hidden h-dvh flex-col gap-8 overflow-y-auto border-r border-neutral-300 bg-neutral-100 p-6 lg:flex">
        <div>
          <Link href="/" className="font-semibold">Mindspire University</Link>
          <p className="mt-2 text-xs font-medium uppercase text-neutral-600">Staff portal</p>
        </div>
        <StaffNavigation items={items} />
        <div className="mt-auto grid gap-4 border-t border-neutral-300 pt-6">
          <Link href="/">View live site</Link>
          <SignOutButton />
        </div>
      </aside>
      <div className="min-w-0">
        <header className="flex items-center justify-between gap-4 border-b border-neutral-300 px-6 py-4 sm:px-10 lg:hidden">
          <p className="text-sm font-semibold">Mindspire University</p>
          <MobileStaffMenu items={items} name={name} role={roleLabel} />
        </header>
        <main id="staff-content" tabIndex={-1} className="mx-auto max-w-6xl px-6 py-8 sm:px-8">
          {children}
        </main>
      </div>
    </div>
  );
}
