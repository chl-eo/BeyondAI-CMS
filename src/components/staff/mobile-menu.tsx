"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { NavigationItem } from "@/features/staff/navigation";
import { StaffNavigation } from "./navigation";
import { SignOutButton } from "./sign-out-button";

export function MobileStaffMenu({ items, name, role }: {
  items: NavigationItem[];
  name: string;
  role: string;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const root = document.documentElement;
    const previousOverflow = root.style.overflow;
    root.style.overflow = "hidden";
    const desktop = window.matchMedia("(min-width: 64rem)");
    const closeOnDesktop = () => { if (desktop.matches) dialog.current?.close(); };
    desktop.addEventListener("change", closeOnDesktop);
    return () => {
      root.style.overflow = previousOverflow;
      desktop.removeEventListener("change", closeOnDesktop);
    };
  }, [open]);

  function close() {
    dialog.current?.close();
    setOpen(false);
  }

  return (
    <div className="lg:hidden">
      <button type="button" aria-label="Open staff menu" aria-haspopup="dialog" aria-expanded={open}
        onClick={() => { dialog.current?.showModal(); setOpen(true); }}
        className="rounded border border-neutral-400 px-4 py-3 text-sm font-medium">
        Menu
      </button>
      <dialog ref={dialog} aria-labelledby="staff-menu-title" onClose={() => setOpen(false)}
        onKeyDown={event => {
          if (event.key !== "Tab") return;
          const controls = event.currentTarget.querySelectorAll<HTMLElement>("a[href], button:not(:disabled)");
          const first = controls[0];
          const last = controls[controls.length - 1];
          if (event.shiftKey && document.activeElement === first) {
            event.preventDefault();
            last?.focus();
          } else if (!event.shiftKey && document.activeElement === last) {
            event.preventDefault();
            first?.focus();
          }
        }}
        onClick={event => { if (event.target === event.currentTarget) close(); }}
        className="fixed inset-y-0 right-0 left-auto m-0 h-dvh max-h-none w-96 max-w-full border-l border-neutral-300 bg-white p-5 backdrop:bg-black/40">
        <div className="flex min-h-full flex-col gap-6">
          <div className="flex items-center justify-between gap-4">
            <h2 id="staff-menu-title" className="font-semibold">Staff menu</h2>
            <button type="button" onClick={close} className="rounded border border-neutral-400 px-3 py-2">Close</button>
          </div>
          <div className="bg-neutral-100 p-4">
            <p className="font-medium">{name}</p>
            <p className="mt-1 text-sm text-neutral-600">{role}</p>
          </div>
          <StaffNavigation items={items} onNavigate={close} />
          <div className="mt-auto grid gap-4 border-t border-neutral-300 pt-6">
            <Link href="/" onClick={close}>View live site</Link>
            <SignOutButton />
          </div>
        </div>
      </dialog>
    </div>
  );
}
