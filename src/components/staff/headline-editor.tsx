"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import type { HeadlineDraft } from "@/features/homepage/draft";
import { headlineLimit, validateHeadline } from "@/features/homepage/headline";
import { previewPath } from "@/features/homepage/revision";

type SaveResponse = { draft?: HeadlineDraft | null; message?: string; field?: string };

export function HeadlineEditor({ initialDraft }: { initialDraft: HeadlineDraft }) {
  const [saved, setSaved] = useState(initialDraft);
  const [headline, setHeadline] = useState(initialDraft.headline);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [fieldError, setFieldError] = useState("");
  const [conflict, setConflict] = useState<{ draft: HeadlineDraft | null } | null>(null);
  const [needsSignIn, setNeedsSignIn] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const dirty = headline !== saved.headline;

  useEffect(() => {
    if (!dirty) return;
    const warnOnReload = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ""; };
    const warnOnLink = (event: MouseEvent) => {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>("a[href]") : null;
      if (!link || link.target === "_blank" || link.hasAttribute("download") || link.hash && link.pathname === location.pathname) return;
      if (!window.confirm("Leave this page and discard your unsaved headline?")) {
        event.preventDefault();
        event.stopPropagation();
      }
    };
    window.addEventListener("beforeunload", warnOnReload);
    document.addEventListener("click", warnOnLink, true);
    return () => {
      window.removeEventListener("beforeunload", warnOnReload);
      document.removeEventListener("click", warnOnLink, true);
    };
  }, [dirty]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || conflict) return;
    const validation = validateHeadline(headline);
    if (!validation.valid) {
      setFieldError(validation.message);
      input.current?.focus();
      return;
    }
    setPending(true);
    setMessage("");
    setFieldError("");
    setNeedsSignIn(false);
    try {
      const response = await fetch("/api/staff/homepage/draft", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ revisionId: saved.id, version: saved.version, headline }),
      });
      const result: SaveResponse = await response.json();
      if (response.status === 409) {
        setConflict({ draft: result.draft ?? null });
      } else if (response.status === 401) {
        setNeedsSignIn(true);
        setMessage("Your session has ended. Sign in again in a new tab, then retry this save. Your text is still here.");
      } else if (response.status === 403) {
        setMessage("This account cannot save the homepage. Your text is still here.");
      } else if (response.status === 400 && result.field === "headline") {
        setFieldError(result.message || "Check the headline and try again.");
      } else if (!response.ok || !result.draft) {
        setMessage("Could not save the draft. Your text is still here. Please try again.");
      } else {
        setSaved(result.draft);
        setHeadline(result.draft.headline);
        setMessage("Draft saved. The live homepage is unchanged.");
      }
    } catch {
      setMessage("Could not save the draft. Your text is still here. Please try again.");
    } finally { setPending(false); }
  }

  function resolveConflict(keepMine: boolean) {
    if (!conflict?.draft) return;
    setSaved(conflict.draft);
    if (!keepMine) setHeadline(conflict.draft.headline);
    setConflict(null);
    setFieldError("");
    setMessage(keepMine ? "Your edit is ready. Save draft to replace the latest saved headline." : "Loaded the latest saved headline.");
    input.current?.focus();
  }

  return (
    <form onSubmit={save} noValidate className="mt-8 border border-neutral-400 p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-neutral-200 pb-4 text-sm">
        <p role="status" aria-live="polite" className="font-medium">{pending ? "Saving draft…" : dirty ? "Unsaved changes" : "Draft saved"}</p>
        <div className="text-neutral-600">
          <p className="font-medium">Revision {saved.number} · Version {saved.version}</p>
          <p className="mt-1">Saved <time dateTime={saved.updatedAt}>{new Date(saved.updatedAt).toLocaleString("en-SG", { timeZone: "Asia/Singapore", dateStyle: "medium", timeStyle: "short" })} SGT</time></p>
        </div>
      </div>

      {conflict && (
        <section aria-label="Draft conflict" className="mt-5 border border-neutral-400 bg-neutral-100 p-4">
          <h2 className="font-semibold">{conflict.draft ? "Draft changed in another tab" : "This revision is no longer editable"}</h2>
          <p role="alert" className="mt-2 text-sm">Your text is still in the field. {conflict.draft ? "Compare the headlines before choosing what to keep." : "Copy your text before reopening the homepage editor."}</p>
          {conflict.draft && (
            <>
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <div>
                  <h3 className="text-sm font-semibold">Latest saved headline</h3>
                  <p className="mt-2 wrap-anywhere">{conflict.draft.headline}</p>
                </div>
                <div>
                  <h3 className="text-sm font-semibold">Your headline</h3>
                  <p className="mt-2 wrap-anywhere">{headline}</p>
                </div>
              </div>
              <div className="mt-4 flex flex-wrap gap-3">
                <button type="button" onClick={() => resolveConflict(true)} className="border border-neutral-500 bg-white px-4 py-3 text-sm font-medium">Keep my edit</button>
                <button type="button" onClick={() => resolveConflict(false)} className="border border-neutral-500 bg-white px-4 py-3 text-sm font-medium">Use saved headline</button>
              </div>
            </>
          )}
        </section>
      )}

      <h2 className="mt-6 text-xl font-semibold">Welcome</h2>
      <label htmlFor="headline" className="mt-4 block text-sm font-medium">Headline</label>
      <input ref={input} id="headline" name="headline" type="text" value={headline} disabled={pending}
        aria-invalid={Boolean(fieldError)} aria-describedby={`headline-help headline-count${fieldError ? " headline-error" : ""}`}
        onChange={event => { setHeadline(event.target.value); setFieldError(""); setMessage(""); }}
        className="mt-2 w-full min-w-0 border border-neutral-400 px-3 py-3 text-base disabled:bg-neutral-100" />
      <div className="mt-2 flex flex-wrap justify-between gap-2 text-sm text-neutral-600">
        <p id="headline-help">1–100 characters. Leading and trailing spaces are trimmed.</p>
        <p id="headline-count">{Array.from(headline.trim()).length} / {headlineLimit} characters</p>
      </div>
      {fieldError && <p id="headline-error" role="alert" className="mt-3 text-sm font-semibold">{fieldError}</p>}
      {message && <p role="status" aria-live="polite" className="mt-4 text-sm">{message}</p>}
      {needsSignIn && <a href="/staff/sign-in" target="_blank" rel="noopener noreferrer" className="mt-3 inline-block underline">Sign in in a new tab</a>}
      <div className="mt-6 flex flex-wrap items-center justify-between gap-4">
        <p className="text-sm text-neutral-600">Saving keeps the public page unchanged.</p>
        <div className="flex w-full gap-3 sm:w-auto">
          <button type="submit" disabled={pending || !dirty || Boolean(conflict)}
            className="flex-1 bg-neutral-900 px-5 py-3 text-sm font-semibold text-white disabled:opacity-50 sm:flex-none">
            {pending ? "Saving…" : "Save draft"}
          </button>
          {dirty || pending || conflict ? (
            <button type="button" disabled aria-describedby="preview-help" className="flex-1 border border-neutral-400 px-5 py-3 text-sm font-semibold opacity-50 sm:flex-none">Preview</button>
          ) : <a href={previewPath(saved)} className="flex-1 border border-neutral-400 px-5 py-3 text-center text-sm font-semibold sm:flex-none">Preview</a>}
        </div>
      </div>
      {(dirty || pending || conflict) && <p id="preview-help" className="mt-3 text-sm text-neutral-600">Save and resolve any conflicts before opening preview.</p>}
    </form>
  );
}
