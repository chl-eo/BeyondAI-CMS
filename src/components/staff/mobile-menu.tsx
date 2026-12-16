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
  const previousOverflow = useRef<string | null>(null);
  const [open, setOpen] = useState(false);

  function restoreOverflow() {
    if (previousOverflow.current !== null) {
      document.documentElement.style.overflow = previousOverflow.current;
      previousOverflow.current = null;
    }
  }

  useEffect(() => {
    if (!open) return;
    const root = document.documentElement;
    if (previousOverflow.current === null) {
      previousOverflow.current = root.style.overflow;
    }
    root.style.overflow = "hidden";
    const desktop = window.matchMedia("(min-width: 64rem)");
    const closeOnDesktop = () => { if (desktop.matches) dialog.current?.close(); };
    desktop.addEventListener("change", closeOnDesktop);
    return () => {
      restoreOverflow();
      desktop.removeEventListener("change", closeOnDesktop);
    };
  }, [open]);

  function close() {
    restoreOverflow();
    dialog.current?.close();
    setOpen(false);
  }

  return (
    <div className="lg:hidden">
      <button
        type="button"
        aria-label="Open staff menu"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => { dialog.current?.showModal(); setOpen(true); }}
        className="rounded-[10px] border border-[#CBD2DC] bg-white px-3.5 py-2 text-sm font-semibold text-[#162032] transition hover:bg-[#F7F8FA]"
      >
        Menu
      </button>
      <dialog
        ref={dialog}
        aria-labelledby="staff-menu-title"
        onCancel={restoreOverflow}
        onClose={() => { restoreOverflow(); setOpen(false); }}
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
        className="fixed inset-y-0 right-0 left-auto m-0 h-dvh max-h-none w-80 max-w-full border-l border-[#E4E7EC] bg-white p-5 shadow-[0_20px_48px_-8px_rgba(15,34,61,0.20)] backdrop:bg-[#162032]/40 backdrop:backdrop-blur-xs"
      >
        <div className="flex min-h-full flex-col gap-5">
          <div className="flex items-center justify-between gap-4 border-b border-[#E4E7EC] pb-4">
            <h2 id="staff-menu-title" className="font-display text-base font-bold text-[#162032]">
              Staff menu
            </h2>
            <button
              type="button"
              onClick={close}
              className="rounded-[10px] border border-[#CBD2DC] bg-white px-3 py-1.5 text-sm font-semibold text-[#162032] transition hover:bg-[#F7F8FA]"
            >
              Close
            </button>
          </div>

          <div className="rounded-[12px] border border-[#E4E7EC] bg-[#F7F8FA] p-3.5">
            <p className="text-sm font-semibold text-[#162032]">{name}</p>
            <p className="mt-0.5 text-xs text-[#697586]">{role}</p>
          </div>

          <StaffNavigation items={items} onNavigate={close} />

          <div className="mt-auto space-y-3 border-t border-[#E4E7EC] pt-5">
            <Link
              href="/"
              onClick={close}
              className="flex w-full items-center justify-center rounded-[10px] bg-[#F1F3F6] px-3.5 py-2.5 text-sm font-semibold text-[#162032] transition hover:bg-[#E4E7EC]"
            >
              View live site
            </Link>
            <SignOutButton />
          </div>
        </div>
      </dialog>
    </div>
  );
}
