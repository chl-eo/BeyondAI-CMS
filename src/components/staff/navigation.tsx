"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { NavigationItem } from "@/features/staff/navigation";

export function StaffNavigation({ items, onNavigate }: {
  items: NavigationItem[];
  onNavigate?: () => void;
}) {
  const pathname = usePathname();
  return (
    <nav aria-label="Staff navigation" className="grid gap-1">
      {items.map(item => item.href ? (
        <Link
          key={item.label}
          href={item.href}
          onClick={onNavigate}
          aria-current={pathname === item.href ? "page" : undefined}
          className="flex items-center justify-between rounded-[10px] px-3 py-2.5 text-sm font-medium text-[#4B5565] transition hover:bg-[#F7F8FA] hover:text-[#162032] aria-[current=page]:bg-[#EEF2F6] aria-[current=page]:font-semibold aria-[current=page]:text-[#162032]"
        >
          {item.label}
        </Link>
      ) : (
        <button
          key={item.label}
          disabled
          type="button"
          className="rounded-[10px] px-3 py-2.5 text-left text-sm text-[#9AA3B2]"
        >
          {item.label}
        </button>
      ))}
    </nav>
  );
}
