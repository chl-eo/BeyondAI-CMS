import Link from "next/link";
import type { ReactNode } from "react";
import { staffRoleLabel, type StaffRole } from "@/features/auth/roles";
import { staffNavigation } from "@/features/staff/navigation";
import { StaffNavigation } from "./navigation";
import { MobileStaffMenu } from "./mobile-menu";
import { SignOutButton } from "./sign-out-button";

function initialsFromName(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "MS";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function StaffShell({ name, role, children }: {
  name: string;
  role: StaffRole;
  children: ReactNode;
}) {
  const items = staffNavigation(role);
  const roleLabel = staffRoleLabel(role);
  const initials = initialsFromName(name);

  return (
    <div className="min-h-dvh bg-[#F7F8FA] text-[#162032] lg:grid lg:grid-cols-[248px_minmax(0,1fr)]">
      <a
        href="#staff-content"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-30 focus:rounded-[10px] focus:bg-[#1E3A5F] focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white"
      >
        Skip to content
      </a>

      <aside className="sticky top-0 hidden h-dvh flex-col gap-6 overflow-y-auto border-r border-[#E4E7EC] bg-white px-4 py-5 lg:flex">
        <Link href="/" className="flex items-center gap-2.5 px-1.5">
          <span
            aria-hidden="true"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[9px] bg-[#1E3A5F] text-white"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
              <path
                d="M5 18V6L12 12L19 6V18"
                stroke="#FFFFFF"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </span>
          <span className="min-w-0">
            <span className="block font-display text-[15px] font-bold leading-tight text-[#162032]">
              Mindspire CMS
            </span>
            <span className="block text-[11px] font-medium text-[#697586]">
              Editorial Portal
            </span>
          </span>
        </Link>

        <StaffNavigation items={items} />

        <div className="mt-auto space-y-3 border-t border-[#E4E7EC] pt-4">
          <div className="flex items-center gap-2.5 rounded-[10px] border border-[#E4E7EC] bg-[#F7F8FA] p-2.5">
            <span
              aria-hidden="true"
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#E4E7EC] text-xs font-semibold text-[#162032]"
            >
              {initials}
            </span>
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-[#162032]">{name}</p>
              <p className="truncate text-[11px] text-[#697586]">{roleLabel}</p>
            </div>
          </div>

          <Link
            href="/"
            className="flex w-full items-center justify-center rounded-[10px] bg-[#F1F3F6] px-3 py-2 text-xs font-semibold text-[#162032] transition hover:bg-[#E4E7EC]"
          >
            View live site
          </Link>
          <SignOutButton />
        </div>
      </aside>

      <div className="min-w-0">
        <header className="sticky top-0 z-10 flex items-center justify-between gap-4 border-b border-[#E4E7EC] bg-white/95 px-5 py-3.5 backdrop-blur-sm sm:px-8 lg:hidden">
          <Link href="/" className="flex items-center gap-2.5">
            <span
              aria-hidden="true"
              className="inline-flex h-7 w-7 items-center justify-center rounded-[8px] bg-[#1E3A5F] text-white"
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none">
                <path
                  d="M5 18V6L12 12L19 6V18"
                  stroke="#FFFFFF"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </span>
            <span className="font-display text-sm font-bold text-[#162032]">Mindspire CMS</span>
          </Link>
          <MobileStaffMenu items={items} name={name} role={roleLabel} />
        </header>

        <main id="staff-content" tabIndex={-1} className="mx-auto max-w-6xl px-5 py-7 sm:px-8 sm:py-8">
          {children}
        </main>
      </div>
    </div>
  );
}
