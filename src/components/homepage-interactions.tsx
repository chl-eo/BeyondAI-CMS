"use client";

import { useEffect, useRef, useState } from "react";
import { InquiryTriggerButton } from "./inquiry-dialog";

const NAV_LINKS = [
  { label: "Programs", href: "#programs" },
  { label: "Campus life", href: "#campus" },
  { label: "Admissions", href: "#admissions" },
  { label: "FAQ", href: "#faq" },
];

export function HomepageHeader() {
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
    <header className="border-b border-neutral-300 bg-white">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-6 py-4 sm:px-10">
        <a href="#top" className="inline-flex items-center gap-2 text-sm font-semibold tracking-tight">
          <span aria-hidden="true" className="inline-flex h-7 w-7 items-center justify-center bg-neutral-900 text-xs font-bold text-white">M</span>
          <span>Mindspire</span>
        </a>

        <button
          ref={toggleRef}
          type="button"
          aria-expanded={menuOpen}
          aria-controls="public-mobile-nav"
          onClick={() => setMenuOpen(open => !open)}
          className="border border-neutral-400 px-3 py-2 text-sm font-semibold md:hidden"
        >
          {menuOpen ? "Close" : "Menu"}
        </button>

        <nav aria-label="Primary navigation" className="hidden items-center gap-6 text-sm font-medium md:flex">
          {NAV_LINKS.map(link => (
            <a key={link.href} href={link.href} className="hover:underline">{link.label}</a>
          ))}
          <InquiryTriggerButton topic="Admissions" label="Ask a question" className="bg-neutral-900 px-4 py-2 font-semibold text-white" />
        </nav>
      </div>

      {menuOpen && (
        <nav id="public-mobile-nav" aria-label="Mobile navigation" className="border-t border-neutral-200 bg-neutral-50 px-6 py-4 md:hidden">
          <ul className="grid gap-3 text-sm font-medium">
            {NAV_LINKS.map(link => (
              <li key={link.href}>
                <a href={link.href} onClick={() => setMenuOpen(false)} className="block py-1 hover:underline">
                  {link.label}
                </a>
              </li>
            ))}
            <li>
              <InquiryTriggerButton topic="Admissions" label="Ask a question" className="mt-1 inline-block bg-neutral-900 px-4 py-2 font-semibold text-white" />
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

  useEffect(() => {
    if (!open) return;
    const previous = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    return () => { document.documentElement.style.overflow = previous; };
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
        className="mt-6 border border-neutral-500 bg-white px-5 py-3 text-sm font-semibold hover:bg-neutral-100"
      >
        View student portfolio
      </button>

      <dialog
        ref={dialogRef}
        aria-labelledby="portfolio-dialog-title"
        onClose={() => {
          setOpen(false);
          triggerRef.current?.focus();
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
          else if (event.shiftKey && document.activeElement === firstControl) { event.preventDefault(); lastControl.focus(); }
          else if (!event.shiftKey && document.activeElement === lastControl) { event.preventDefault(); firstControl.focus(); }
        }}
        className="m-auto max-h-[90dvh] w-[calc(100%_-_2rem)] max-w-xl overflow-y-auto border border-neutral-400 bg-white p-6 backdrop:bg-black/40 sm:p-8"
      >
        <div className="flex items-start justify-between gap-4 border-b border-neutral-200 pb-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-neutral-600">Illustrative example</p>
            <h2 id="portfolio-dialog-title" className="mt-1 text-2xl font-semibold">Student portfolio</h2>
          </div>
          <button type="button" onClick={closeDialog} className="border border-neutral-500 px-3 py-2 text-sm font-semibold">
            Close
          </button>
        </div>

        <p className="mt-4 text-sm text-neutral-600">
          Faculty assess quality of evidence, clarity of reasoning and ability to revise.
        </p>

        <div className="mt-5 space-y-4">
          <article className="border border-neutral-300 p-4">
            <h3 className="text-sm font-semibold">First draft</h3>
            <p className="mt-2 whitespace-pre-wrap wrap-anywhere text-sm text-neutral-800">{first}</p>
          </article>
          <article className="border border-neutral-300 bg-neutral-50 p-4">
            <h3 className="text-sm font-semibold">Peer feedback</h3>
            <p className="mt-2 whitespace-pre-wrap wrap-anywhere text-sm text-neutral-800">{peer}</p>
          </article>
          <article className="border border-neutral-400 bg-neutral-100 p-4">
            <h3 className="text-sm font-semibold">Revised conclusion</h3>
            <p className="mt-2 whitespace-pre-wrap wrap-anywhere text-sm text-neutral-800">{revision}</p>
          </article>
        </div>

        <div className="mt-6">
          <button type="button" onClick={closeDialog} className="bg-neutral-900 px-5 py-3 text-sm font-semibold text-white">
            Back to campus life
          </button>
        </div>
      </dialog>
    </>
  );
}
