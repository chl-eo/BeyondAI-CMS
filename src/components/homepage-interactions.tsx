"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { InquiryTriggerButton } from "./inquiry-dialog";

const NAV_LINKS = [
  { label: "Class", href: "#class" },
  { label: "Programs", href: "#programs" },
  { label: "Campus life", href: "#campus" },
  { label: "Admissions", href: "#admissions" },
  { label: "FAQ", href: "#faq" },
];

export function HomepageHeader({ isPreview = false }: { isPreview?: boolean }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const toggleRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMenuOpen(false);
        toggleRef.current?.focus();
      }
    };
    const onResize = () => {
      if (window.innerWidth >= 768) setMenuOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("resize", onResize);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("resize", onResize);
    };
  }, [menuOpen]);

  return (
    <header className="sticky top-0 z-20 border-b border-white/15 bg-[#0B1E38]/95 text-white backdrop-blur-md">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-6 py-3.5 sm:px-10">
        <a
          href="#top"
          className="inline-flex items-center gap-2.5 font-display text-base font-bold tracking-tight text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
        >
          <span
            aria-hidden="true"
            className="inline-flex h-8 w-8 items-center justify-center rounded-[9px] bg-white/15 ring-1 ring-white/25"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
              <path
                d="M5 18V6L12 12L19 6V18"
                stroke="#FFFFFF"
                strokeWidth="2.3"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </span>
          <span>Mindspire</span>
        </a>

        <button
          ref={toggleRef}
          type="button"
          aria-expanded={menuOpen}
          aria-controls="public-mobile-nav"
          onClick={() => setMenuOpen(open => !open)}
          className="rounded-full border border-white/30 bg-white/10 px-4 py-1.5 text-sm font-semibold text-white transition hover:bg-white/20 md:hidden"
        >
          {menuOpen ? "Close" : "Menu"}
        </button>

        <nav aria-label="Primary navigation" className="hidden items-center gap-6 text-sm font-medium md:flex">
          {NAV_LINKS.map(link => (
            <a
              key={link.href}
              href={link.href}
              className="text-sky-100/90 transition hover:text-white hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              {link.label}
            </a>
          ))}
          <div className="flex items-center gap-2.5">
            {!isPreview && (
              <Link
                href="/staff/sign-in"
                className="inline-flex items-center justify-center rounded-full border border-white/30 bg-white/15 px-4 py-2 text-sm font-medium text-white backdrop-blur-xs transition hover:bg-white/25 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              >
                Staff portal
              </Link>
            )}
            <InquiryTriggerButton
              topic="Admissions"
              label="Ask a question"
              className="rounded-full bg-white px-4 py-2 text-sm font-semibold text-[#0F223D] shadow-sm transition hover:bg-sky-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            />
          </div>
        </nav>
      </div>

      {menuOpen && (
        <nav
          id="public-mobile-nav"
          aria-label="Mobile navigation"
          className="border-t border-white/15 bg-[#081529] px-6 py-5 md:hidden"
        >
          <ul className="grid gap-3 text-sm font-medium">
            {NAV_LINKS.map(link => (
              <li key={link.href}>
                <a
                  href={link.href}
                  onClick={() => setMenuOpen(false)}
                  className="block rounded-lg px-2 py-1.5 text-sky-100 transition hover:bg-white/10 hover:text-white"
                >
                  {link.label}
                </a>
              </li>
            ))}
            <li className="flex flex-wrap items-center gap-2.5 pt-2">
              {!isPreview && (
                <Link
                  href="/staff/sign-in"
                  onClick={() => setMenuOpen(false)}
                  className="inline-flex items-center justify-center rounded-full border border-white/30 bg-white/15 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-white/25"
                >
                  Staff portal
                </Link>
              )}
              <InquiryTriggerButton
                topic="Admissions"
                label="Ask a question"
                className="inline-flex rounded-full bg-white px-5 py-2.5 text-sm font-semibold text-[#0F223D] transition hover:bg-sky-50"
              />
            </li>
          </ul>
        </nav>
      )}
    </header>
  );
}

export function PortfolioModal({
  first,
  peer,
  revision,
}: {
  first: string;
  peer: string;
  revision: string;
}) {
  const [open, setOpen] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const skipFocusRestore = useRef(false);

  useEffect(() => {
    if (!open) return;
    const previous = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    return () => {
      document.documentElement.style.overflow = previous;
    };
  }, [open]);

  function openDialog() {
    setOpen(true);
    dialogRef.current?.showModal();
  }

  function closeDialog() {
    dialogRef.current?.close();
    setOpen(false);
    triggerRef.current?.focus();
  }

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={openDialog}
        className="mt-6 inline-flex items-center justify-center rounded-full bg-[#1D6CE0] px-6 py-3 text-sm font-semibold text-white shadow-[0_4px_14px_rgba(29,108,224,0.28)] transition hover:bg-[#1557BA] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D6CE0]"
      >
        View student portfolio
      </button>

      <dialog
        ref={dialogRef}
        aria-labelledby="portfolio-dialog-title"
        onClose={() => {
          setOpen(false);
          if (!skipFocusRestore.current) {
            triggerRef.current?.focus();
          }
          skipFocusRestore.current = false;
        }}
        onClick={event => {
          if (event.target === event.currentTarget) closeDialog();
        }}
        onKeyDown={event => {
          if (event.key !== "Tab") return;
          const controls = event.currentTarget.querySelectorAll<HTMLElement>("a[href], button:not(:disabled)");
          const firstControl = controls[0];
          const lastControl = controls[controls.length - 1];
          if (!firstControl) event.preventDefault();
          else if (event.shiftKey && document.activeElement === firstControl) {
            event.preventDefault();
            lastControl.focus();
          } else if (!event.shiftKey && document.activeElement === lastControl) {
            event.preventDefault();
            firstControl.focus();
          }
        }}
        className="m-auto max-h-[90dvh] w-[calc(100%_-_2rem)] max-w-xl overflow-y-auto rounded-[20px] border border-[#E4EAF2] bg-white p-0 shadow-[0_20px_48px_-8px_rgba(11,30,56,0.28)] backdrop:bg-[#0B1E38]/60 backdrop:backdrop-blur-xs"
      >
        <div className="flex items-start justify-between gap-4 bg-[#0B1E38] px-6 py-5 text-white sm:px-7">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-sky-200">
              Illustrative example
            </p>
            <h2 id="portfolio-dialog-title" className="mt-1 font-display text-2xl font-bold">
              Student portfolio
            </h2>
          </div>
          <button
            type="button"
            onClick={closeDialog}
            className="rounded-full border border-white/30 bg-white/10 px-3.5 py-1.5 text-sm font-semibold text-white transition hover:bg-white/20"
          >
            Close
          </button>
        </div>

        <div className="p-6 sm:p-7">
          <p className="text-sm leading-relaxed text-[#4E627A]">
            Faculty assess quality of evidence, clarity of reasoning and ability to revise.
          </p>

          <div className="mt-5 space-y-3.5">
            <article className="rounded-2xl border border-[#E4EAF2] bg-white p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-[#1D6CE0]">Step 1</p>
              <h3 className="mt-1 font-display text-sm font-semibold text-[#0F223D]">First draft</h3>
              <p className="mt-1.5 whitespace-pre-wrap wrap-anywhere text-sm leading-relaxed text-[#4E627A]">
                {first}
              </p>
            </article>
            <article className="rounded-2xl border border-[#E4EAF2] bg-[#EEF5FC]/70 p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-[#1D6CE0]">Step 2</p>
              <h3 className="mt-1 font-display text-sm font-semibold text-[#0F223D]">Peer feedback</h3>
              <p className="mt-1.5 whitespace-pre-wrap wrap-anywhere text-sm leading-relaxed text-[#4E627A]">
                {peer}
              </p>
            </article>
            <article className="rounded-2xl border border-[#1D6CE0]/25 bg-[#EEF5FC] p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-[#1D6CE0]">Step 3</p>
              <h3 className="mt-1 font-display text-sm font-semibold text-[#0F223D]">Revised conclusion</h3>
              <p className="mt-1.5 whitespace-pre-wrap wrap-anywhere text-sm leading-relaxed text-[#0F223D]">
                {revision}
              </p>
            </article>
          </div>

        <div className="mt-6">
          <button
            type="button"
            onClick={closeDialog}
            className="inline-flex items-center justify-center rounded-full bg-[#1D6CE0] px-6 py-3 text-sm font-semibold text-white transition hover:bg-[#1557BA]"
          >
            Back to campus life
          </button>
        </div>
      </div>
    </dialog>
  </>
);
}

export function AdmissionsContactModal({
  label,
  className,
}: {
  label: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const skipFocusRestore = useRef(false);

  useEffect(() => {
    if (!open) return;
    const previous = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    return () => {
      document.documentElement.style.overflow = previous;
    };
  }, [open]);

  function openDialog() {
    setOpen(true);
    dialogRef.current?.showModal();
  }

  function closeDialog(restoreFocus = true) {
    skipFocusRestore.current = !restoreFocus;
    dialogRef.current?.close();
    setOpen(false);
    if (restoreFocus) triggerRef.current?.focus();
  }

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={openDialog}
        className={className}
      >
        {label}
      </button>

      <dialog
        ref={dialogRef}
        aria-labelledby="admissions-contact-title"
        onClose={() => {
          setOpen(false);
          if (!skipFocusRestore.current) {
            triggerRef.current?.focus();
          }
          skipFocusRestore.current = false;
        }}
        onClick={event => {
          if (event.target === event.currentTarget) closeDialog();
        }}
        onKeyDown={event => {
          if (event.key !== "Tab") return;
          const controls = event.currentTarget.querySelectorAll<HTMLElement>("a[href], button:not(:disabled)");
          const firstControl = controls[0];
          const lastControl = controls[controls.length - 1];
          if (!firstControl) event.preventDefault();
          else if (event.shiftKey && document.activeElement === firstControl) {
            event.preventDefault();
            lastControl.focus();
          } else if (!event.shiftKey && document.activeElement === lastControl) {
            event.preventDefault();
            firstControl.focus();
          }
        }}
        className="m-auto max-h-[90dvh] w-[calc(100%_-_2rem)] max-w-2xl overflow-y-auto rounded-[20px] border border-[#E4EAF2] bg-white p-0 shadow-[0_20px_48px_-8px_rgba(11,30,56,0.28)] backdrop:bg-[#0B1E38]/60 backdrop:backdrop-blur-xs"
      >
        <div className="flex items-start justify-between gap-4 bg-[#0B1E38] px-6 py-5 text-white sm:px-7">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-sky-200">
              Mindspire University · Admissions Office
            </p>
            <h2 id="admissions-contact-title" className="mt-1 font-display text-2xl font-bold">
              University contact details
            </h2>
          </div>
          <button
            type="button"
            onClick={() => closeDialog()}
            className="rounded-full border border-white/30 bg-white/10 px-3.5 py-1.5 text-sm font-semibold text-white transition hover:bg-white/20"
          >
            Close
          </button>
        </div>

        <div className="space-y-4 p-6 sm:p-7">
          <p className="text-sm leading-relaxed text-[#4E627A]">
            Reach our admissions team in Manila for program checklists, scholarship questions, or scheduled seminar visits.
          </p>

          <dl className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-2xl border border-[#E4EAF2] bg-[#EEF5FC]/70 p-4">
              <dt className="text-xs font-semibold uppercase tracking-wide text-[#1D6CE0]">Email</dt>
              <dd className="mt-1.5 text-sm font-semibold text-[#0F223D]">
                admissions@mindspire-u.edu.ph
              </dd>
              <dd className="mt-0.5 text-xs text-[#4E627A]">Official domain: mindspire-u.edu.ph</dd>
            </div>

            <div className="rounded-2xl border border-[#E4EAF2] bg-[#EEF5FC]/70 p-4">
              <dt className="text-xs font-semibold uppercase tracking-wide text-[#1D6CE0]">Telephone (PH)</dt>
              <dd className="mt-1.5 text-sm font-semibold text-[#0F223D]">+63 (02) 8555-0194</dd>
              <dd className="mt-0.5 text-xs text-[#4E627A]">Admissions Desk · Local ext. 104</dd>
            </div>

            <div className="rounded-2xl border border-[#E4EAF2] bg-white p-4 sm:col-span-2">
              <dt className="text-xs font-semibold uppercase tracking-wide text-[#1D6CE0]">Campus Location</dt>
              <dd className="mt-1.5 text-sm font-semibold text-[#0F223D]">
                North Hall, Mindspire University Campus, Ermita, Manila, Philippines
              </dd>
              <dd className="mt-0.5 text-xs text-[#4E627A]">1000 Metro Manila · Visitor check-in at Main Gate</dd>
            </div>

            <div className="rounded-2xl border border-[#E4EAF2] bg-white p-4">
              <dt className="text-xs font-semibold uppercase tracking-wide text-[#1D6CE0]">Office Hours</dt>
              <dd className="mt-1.5 text-sm font-semibold text-[#0F223D]">Mon – Fri, 8:00 AM – 5:00 PM</dd>
              <dd className="mt-0.5 text-xs text-[#4E627A]">Philippine Standard Time (UTC+8)</dd>
            </div>

            <div className="rounded-2xl border border-[#E4EAF2] bg-white p-4">
              <dt className="text-xs font-semibold uppercase tracking-wide text-[#1D6CE0]">Campus Visits</dt>
              <dd className="mt-1.5 text-sm font-semibold text-[#0F223D]">Guided tours &amp; open seminars</dd>
              <dd className="mt-0.5 text-xs text-[#4E627A]">Saturdays by appointment</dd>
            </div>
          </dl>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E4EAF2] pt-4">
            <button
              type="button"
              onClick={() => closeDialog()}
              className="rounded-full border border-[#CBD5E1] bg-white px-5 py-2.5 text-sm font-semibold text-[#4E627A] transition hover:bg-[#F6F8FB]"
            >
              Back to page
            </button>
            <InquiryTriggerButton
              topic="Admissions"
              label="Send a private inquiry"
              onBeforeOpen={() => closeDialog(false)}
              className="inline-flex items-center justify-center rounded-full bg-[#1D6CE0] px-6 py-2.5 text-sm font-semibold text-white transition hover:bg-[#1557BA]"
            />
          </div>
        </div>
      </dialog>
    </>
  );
}
