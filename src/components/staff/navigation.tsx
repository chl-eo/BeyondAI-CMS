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
    <nav aria-label="Staff navigation" className="grid gap-2">
      {items.map(item => item.href ? (
        <Link key={item.label} href={item.href} onClick={onNavigate}
          aria-current={pathname === item.href ? "page" : undefined}
          className="rounded px-3 py-3 text-sm font-medium hover:bg-neutral-200 aria-[current=page]:bg-neutral-300">
          {item.label}
        </Link>
      ) : (
        <button key={item.label} disabled type="button"
          className="rounded px-3 py-3 text-left text-sm text-neutral-400">
          {item.label}
        </button>
      ))}
    </nav>
  );
}
