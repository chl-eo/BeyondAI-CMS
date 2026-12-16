"use client";

import { useEffect, useRef, useState } from "react";
import { diffHomepageContent } from "@/features/homepage/content";
import { previewContentPath, revisionStatusLabel } from "@/features/homepage/revision";
import type { HomepagePreview } from "@/server/homepage/preview";
import type { SubmissionResult } from "@/server/homepage/submit";
import { RevisionComparison } from "./revision-comparison";

function savedTime(value: string) {
  return new Date(value).toLocaleString("en-SG", { timeZone: "Asia/Singapore", dateStyle: "medium", timeStyle: "short" }) + " SGT";
}

function HeadlineComparison({ preview }: { preview: HomepagePreview }) {
  return (
    <section aria-label="Headline comparison" className="grid gap-4 border border-neutral-400 p-4 sm:grid-cols-2">
      <div>
        <h3 className="text-sm font-semibold text-neutral-600">Live headline</h3>
        <p className="mt-2 wrap-anywhere">{preview.live?.headline || "No published homepage."}</p>
      </div>
      <div>
        <h3 className="text-sm font-semibold text-neutral-600">Saved headline</h3>
        <p className="mt-2 wrap-anywhere">{preview.revision.headline}</p>
      </div>
    </section>
  );
}

export function HomepagePreviewScreen({ preview, canSubmit, returnPath }: {
  preview: HomepagePreview; canSubmit: boolean; returnPath: string;
}) {
  const [view, setView] = useState<"revision" | "live">("revision");
  const [device, setDevice] = useState<"desktop" | "mobile">("desktop");
  const [submission, setSubmission] = useState(preview.revision.submission);
  const [pending, setPending] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [message, setMessage] = useState("");
  const [stale, setStale] = useState(false);
  const [needsSignIn, setNeedsSignIn] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const revision = preview.revision;
  const inReview = revision.status === "IN_REVIEW" || Boolean(submission && revision.status === "DRAFT");
  const allowed = canSubmit && preview.canSubmit && !inReview && !stale;
  const shown = view === "live" ? preview.live : revision;
  const diffs = diffHomepageContent(revision.content, preview.live?.content ?? null);

  useEffect(() => {
    if (!confirmOpen) return;
    const previous = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    return () => { document.documentElement.style.overflow = previous; };
  }, [confirmOpen]);

  function close() { dialog.current?.close(); setConfirmOpen(false); }

  async function submit() {
    if (pending || !allowed) return;
    setPending(true);
    setMessage("");
    setNeedsSignIn(false);
    try {
      const response = await fetch("/api/staff/homepage/submit", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ revisionId: revision.id, version: revision.version, confirmed: true }),
      });
      const result: SubmissionResult | { message?: string } = await response.json();
      if (response.ok && "kind" in result && (result.kind === "submitted" || result.kind === "alreadySubmitted")) {
        setSubmission({ actorName: result.actorName, submittedAt: result.submittedAt });
        setMessage("Submitted for review. This revision is locked. The public homepage is unchanged.");
        close();
      } else if (response.status === 409) {
        setStale(true);
        setMessage("This preview is out of date. Reopen the homepage editor and preview the saved revision again.");
        close();
      } else if (response.status === 401) {
        setNeedsSignIn(true);
        setMessage("Your session has ended. Sign in again in a new tab, then retry this submission.");
      } else if (response.status === 403) {
        setMessage("This account cannot submit this revision.");
      } else {
        setMessage("Could not verify the submission. Retry to check its status. A retry will not create another submission.");
      }
    } catch {
      setMessage("Could not verify the submission. Retry to check its status. A retry will not create another submission.");
    } finally { setPending(false); }
  }

  const bannerStatus = inReview
    ? "In review · This revision is locked."
    : revision.status === "DRAFT"
      ? "Saved revision · Only staff can see this preview."
      : `${revisionStatusLabel(revision.status, preview.live?.id === revision.id)} · Only staff can see this preview.`;

  return (
    <main className="min-w-0">
      <header className="flex flex-wrap items-center justify-between gap-4 bg-neutral-900 p-5 text-white">
        <div>
          <h1 className="text-sm font-semibold uppercase">Private preview</h1>
          <p className="mt-1 font-semibold">Revision {shown?.number} · {device === "desktop" ? "Desktop" : "Mobile"}</p>
        </div>
        <div role="group" aria-label="Preview version" className="flex gap-2 text-sm">
          <button type="button" disabled={!preview.live} aria-pressed={view === "live"} onClick={() => setView("live")} className="border border-neutral-500 px-4 py-3 aria-pressed:bg-white aria-pressed:text-neutral-950 disabled:opacity-50">Live {preview.live?.number}</button>
          <button type="button" aria-pressed={view === "revision"} onClick={() => setView("revision")} className="border border-neutral-500 px-4 py-3 aria-pressed:bg-white aria-pressed:text-neutral-950">Saved {revision.number}</button>
        </div>
        <div role="group" aria-label="Preview size" className="flex gap-2 text-sm">
          <button type="button" aria-pressed={device === "desktop"} onClick={() => setDevice("desktop")} className="border border-neutral-500 px-4 py-3 aria-pressed:bg-white aria-pressed:text-neutral-950">Desktop</button>
          <button type="button" aria-pressed={device === "mobile"} onClick={() => setDevice("mobile")} className="border border-neutral-500 px-4 py-3 aria-pressed:bg-white aria-pressed:text-neutral-950">Mobile</button>
        </div>
        <a href={returnPath} className="border border-neutral-500 px-4 py-3 text-sm font-semibold">{returnPath === "/staff/homepage" ? "Back to editor" : "Back to dashboard"}</a>
      </header>

      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-neutral-300 bg-neutral-200 p-5">
        <div className="min-w-0 text-sm">
          <p className="font-semibold">{bannerStatus}</p>
          <p className="mt-1">Visitors see {preview.live ? `Revision ${preview.live.number}` : "no published homepage"}. Submission keeps the public page unchanged.</p>
          {submission && <p className="mt-1">Submitted by {submission.actorName} · <time dateTime={submission.submittedAt}>{savedTime(submission.submittedAt)}</time></p>}
          {revision.feedback && <p className="mt-1">Reviewer feedback ({revision.feedback.actorName}): {revision.feedback.reason}</p>}
        </div>
        {allowed && view === "revision" && (
          <button type="button" onClick={() => { setMessage(""); dialog.current?.showModal(); setConfirmOpen(true); }} className="bg-neutral-900 px-5 py-3 text-sm font-semibold text-white">Submit for review</button>
        )}
      </div>
      {message && !confirmOpen && <p role="status" className="border-b border-neutral-300 p-5 text-sm font-medium">{message}</p>}

      <div className="mx-auto max-w-6xl space-y-5 p-5">
        <dl className="grid gap-4 text-sm sm:grid-cols-2">
          <div>
            <dt className="font-semibold">Saved revision</dt>
            <dd className="mt-1 wrap-anywhere">Revision {revision.number} · Version {revision.version} · {revision.id}</dd>
            <dd className="mt-1">Saved <time dateTime={revision.savedAt}>{savedTime(revision.savedAt)}</time></dd>
          </div>
          <div>
            <dt className="font-semibold">Live revision</dt>
            <dd className="mt-1 wrap-anywhere">{preview.live ? `Revision ${preview.live.number} · Version ${preview.live.version} · ${preview.live.id}` : "No published homepage."}</dd>
          </div>
        </dl>
        <HeadlineComparison preview={preview} />
        {(diffs.length > 0 ||
          (revision.welcomePhotoAssetId ?? null) !== (preview.live?.welcomePhotoAssetId ?? null) ||
          (revision.photoAssetId ?? null) !== (preview.live?.photoAssetId ?? null)) && (
          <details className="border border-neutral-300 p-4">
            <summary className="cursor-pointer text-sm font-semibold">
              Compare all changed fields ({diffs.length +
                ((revision.welcomePhotoAssetId ?? null) !== (preview.live?.welcomePhotoAssetId ?? null) ? 1 : 0) +
                ((revision.photoAssetId ?? null) !== (preview.live?.photoAssetId ?? null) ? 1 : 0)})
            </summary>
            <div className="mt-4">
              <RevisionComparison
                diffs={diffs}
                liveLabel={preview.live ? `Live · Revision ${preview.live.number}` : "Live"}
                proposedLabel={`Saved · Revision ${revision.number}`}
                liveWelcomePhotoAssetId={preview.live?.welcomePhotoAssetId}
                proposedWelcomePhotoAssetId={revision.welcomePhotoAssetId}
                liveWelcomeAlt={preview.live?.content.welcomePhotoAlt}
                proposedWelcomeAlt={revision.content.welcomePhotoAlt}
                livePhotoAssetId={preview.live?.photoAssetId}
                proposedPhotoAssetId={revision.photoAssetId}
                liveAlt={preview.live?.content.campusPhotoAlt}
                proposedAlt={revision.content.campusPhotoAlt}
              />
            </div>
          </details>
        )}
      </div>

      <section aria-label="Page preview" className="min-w-0 overflow-x-auto bg-neutral-100 p-4">
        {shown && <iframe title="Homepage preview" referrerPolicy="same-origin"
          src={previewContentPath(shown)}
          className={`mx-auto box-content h-[680px] border border-neutral-400 bg-white ${device === "mobile" ? "w-[390px]" : "w-[1280px]"}`} />}
      </section>

      <dialog ref={dialog} aria-labelledby="submit-title" aria-describedby="submit-description"
        onClose={() => setConfirmOpen(false)} onCancel={event => { if (pending) event.preventDefault(); }}
        onClick={event => { if (!pending && event.target === event.currentTarget) close(); }}
        onKeyDown={event => {
          if (event.key !== "Tab") return;
          const controls = event.currentTarget.querySelectorAll<HTMLElement>("a[href], button:not(:disabled)");
          const first = controls[0], last = controls[controls.length - 1];
          if (!first) event.preventDefault();
          else if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
          else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
        }} className="m-auto max-h-[90dvh] w-[calc(100%_-_2rem)] max-w-xl overflow-y-auto border border-neutral-400 bg-white p-6 backdrop:bg-black/40 sm:p-8">
        <p className="text-sm font-semibold text-neutral-600">Homepage / Revision {revision.number} / Version {revision.version}</p>
        <h2 id="submit-title" className="mt-4 text-2xl font-semibold">Submit for review?</h2>
        <p id="submit-description" className="my-5 text-sm">The reviewer will receive this exact saved revision. It will be locked for review. Visitors will continue seeing the current published homepage.</p>
        <HeadlineComparison preview={preview} />
        {message && confirmOpen && <p role="alert" className="mt-4 text-sm">{message}</p>}
        {needsSignIn && <a href="/staff/sign-in" target="_blank" rel="noopener noreferrer" className="mt-4 inline-block text-sm underline">Sign in in a new tab</a>}
        <div className="mt-6 flex flex-wrap gap-3">
          <button type="button" disabled={pending} onClick={close} className="flex-1 border border-neutral-500 px-4 py-3 text-sm font-semibold disabled:opacity-50">Cancel</button>
          <button type="button" disabled={pending} onClick={submit} className="flex-1 bg-neutral-900 px-4 py-3 text-sm font-semibold text-white disabled:opacity-50">{pending ? "Submitting…" : `Submit revision ${revision.number}`}</button>
        </div>
      </dialog>
    </main>
  );
}
