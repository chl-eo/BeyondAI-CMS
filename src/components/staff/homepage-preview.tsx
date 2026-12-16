"use client";

import { useEffect, useRef, useState } from "react";
import { diffHomepageContent } from "@/features/homepage/content";
import { previewContentPath, revisionStatusLabel } from "@/features/homepage/revision";
import type { HomepagePreview } from "@/server/homepage/preview";
import type { SubmissionResult } from "@/server/homepage/submit";
import { RevisionComparison } from "./revision-comparison";
import { StatusPill, toneForStatus } from "./status-pill";

function savedTime(value: string) {
  return new Date(value).toLocaleString("en-SG", { timeZone: "Asia/Singapore", dateStyle: "medium", timeStyle: "short" }) + " SGT";
}

function HeadlineComparison({ preview }: { preview: HomepagePreview }) {
  return (
    <section aria-label="Headline comparison" className="grid gap-4 rounded-2xl border border-[#E4E7EC] bg-white p-5 sm:grid-cols-2">
      <div className="rounded-[10px] border border-[#E4E7EC] bg-[#F7F8FA] p-4">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-[#697586]">Live headline</h3>
        <p className="mt-1.5 wrap-anywhere text-sm text-[#4B5565]">{preview.live?.headline || "No published homepage."}</p>
      </div>
      <div className="rounded-[10px] border-[1.5px] border-[#1E3A5F] bg-white p-4">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-[#1E3A5F]">Saved headline</h3>
        <p className="mt-1.5 wrap-anywhere text-sm font-medium text-[#162032]">{preview.revision.headline}</p>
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
    <main className="min-h-dvh min-w-0 bg-[#F7F8FA] text-[#162032]">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E4E7EC] bg-white px-6 py-4 shadow-[0_2px_10px_rgba(15,34,61,0.04)]">
        <div className="flex flex-wrap items-center gap-3">
          <div>
            <h1 className="text-xs font-semibold uppercase tracking-wider text-[#697586]">Private preview</h1>
            <p className="mt-0.5 font-display text-base font-bold text-[#162032]">
              Revision {shown?.number} · {device === "desktop" ? "Desktop" : "Mobile"}
            </p>
          </div>
          <StatusPill
            label={inReview ? "In review" : revisionStatusLabel(revision.status, preview.live?.id === revision.id)}
            tone={inReview ? "review" : toneForStatus(revision.status, preview.live?.id === revision.id)}
          />
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div role="group" aria-label="Preview version" className="inline-flex rounded-[10px] border border-[#E4E7EC] bg-[#F7F8FA] p-1 text-xs font-semibold">
            <button
              type="button"
              disabled={!preview.live}
              aria-pressed={view === "live"}
              onClick={() => setView("live")}
              className="rounded-[8px] px-3 py-2 text-[#4B5565] transition aria-pressed:bg-white aria-pressed:text-[#162032] aria-pressed:shadow-xs disabled:opacity-45"
            >
              Live {preview.live?.number}
            </button>
            <button
              type="button"
              aria-pressed={view === "revision"}
              onClick={() => setView("revision")}
              className="rounded-[8px] px-3 py-2 text-[#4B5565] transition aria-pressed:bg-white aria-pressed:text-[#162032] aria-pressed:shadow-xs"
            >
              Saved {revision.number}
            </button>
          </div>

          <div role="group" aria-label="Preview size" className="inline-flex rounded-[10px] border border-[#E4E7EC] bg-[#F7F8FA] p-1 text-xs font-semibold">
            <button
              type="button"
              aria-pressed={device === "desktop"}
              onClick={() => setDevice("desktop")}
              className="rounded-[8px] px-3 py-2 text-[#4B5565] transition aria-pressed:bg-white aria-pressed:text-[#162032] aria-pressed:shadow-xs"
            >
              Desktop
            </button>
            <button
              type="button"
              aria-pressed={device === "mobile"}
              onClick={() => setDevice("mobile")}
              className="rounded-[8px] px-3 py-2 text-[#4B5565] transition aria-pressed:bg-white aria-pressed:text-[#162032] aria-pressed:shadow-xs"
            >
              Mobile
            </button>
          </div>

          <a
            href={returnPath}
            className="rounded-[10px] border border-[#CBD2DC] bg-white px-4 py-2 text-sm font-semibold text-[#162032] transition hover:bg-[#F7F8FA]"
          >
            {returnPath === "/staff/homepage" ? "Back to editor" : "Back to dashboard"}
          </a>
        </div>
      </header>

      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E4E7EC] bg-[#F1F3F6] px-6 py-4">
        <div className="min-w-0 text-sm">
          <p className="font-semibold text-[#162032]">{bannerStatus}</p>
          <p className="mt-0.5 text-xs text-[#4B5565]">
            Visitors see {preview.live ? `Revision ${preview.live.number}` : "no published homepage"}. Submission keeps the public page unchanged.
          </p>
          {submission && (
            <p className="mt-1 text-xs text-[#697586]">
              Submitted by {submission.actorName} · <time dateTime={submission.submittedAt}>{savedTime(submission.submittedAt)}</time>
            </p>
          )}
          {revision.feedback && (
            <p className="mt-1 text-xs font-medium text-[#863846]">
              Reviewer feedback ({revision.feedback.actorName}): {revision.feedback.reason}
            </p>
          )}
        </div>
        {allowed && view === "revision" && (
          <button
            type="button"
            onClick={() => { setMessage(""); dialog.current?.showModal(); setConfirmOpen(true); }}
            className="rounded-[10px] bg-[#1E3A5F] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#152B47]"
          >
            Submit for review
          </button>
        )}
      </div>

      {message && !confirmOpen && (
        <p role="status" className="border-b border-[#E4E7EC] bg-white px-6 py-3.5 text-sm font-medium text-[#162032]">
          {message}
        </p>
      )}

      <div className="mx-auto max-w-6xl space-y-5 p-6">
        <dl className="grid gap-4 rounded-2xl border border-[#E4E7EC] bg-white p-5 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-xs font-semibold uppercase tracking-wide text-[#697586]">Saved revision</dt>
            <dd className="mt-1 wrap-anywhere font-medium text-[#162032]">
              Revision {revision.number} · Version {revision.version} · {revision.id}
            </dd>
            <dd className="mt-1 text-xs text-[#697586]">
              Saved <time dateTime={revision.savedAt}>{savedTime(revision.savedAt)}</time>
            </dd>
          </div>
          <div>
            <dt className="text-xs font-semibold uppercase tracking-wide text-[#697586]">Live revision</dt>
            <dd className="mt-1 wrap-anywhere font-medium text-[#162032]">
              {preview.live ? `Revision ${preview.live.number} · Version ${preview.live.version} · ${preview.live.id}` : "No published homepage."}
            </dd>
          </div>
        </dl>

        <HeadlineComparison preview={preview} />

        {(diffs.length > 0 ||
          (revision.welcomePhotoAssetId ?? null) !== (preview.live?.welcomePhotoAssetId ?? null) ||
          (revision.photoAssetId ?? null) !== (preview.live?.photoAssetId ?? null)) && (
          <details className="rounded-2xl border border-[#E4E7EC] bg-white p-5">
            <summary className="cursor-pointer text-sm font-semibold text-[#162032]">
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

      <section aria-label="Page preview" className="min-w-0 overflow-x-auto px-4 pb-10">
        {shown && (
          <iframe
            title="Homepage preview"
            referrerPolicy="same-origin"
            src={previewContentPath(shown)}
            className={`mx-auto box-content h-[680px] rounded-2xl border border-[#CBD2DC] bg-white shadow-[0_10px_28px_-4px_rgba(15,34,61,0.12)] ${
              device === "mobile" ? "w-[390px]" : "w-[1280px]"
            }`}
          />
        )}
      </section>

      <dialog
        ref={dialog}
        aria-labelledby="submit-title"
        aria-describedby="submit-description"
        onClose={() => setConfirmOpen(false)}
        onCancel={event => { if (pending) event.preventDefault(); }}
        onClick={event => { if (!pending && event.target === event.currentTarget) close(); }}
        onKeyDown={event => {
          if (event.key !== "Tab") return;
          const controls = event.currentTarget.querySelectorAll<HTMLElement>("a[href], button:not(:disabled)");
          const first = controls[0], last = controls[controls.length - 1];
          if (!first) event.preventDefault();
          else if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
          else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
        }}
        className="m-auto max-h-[90dvh] w-[calc(100%_-_2rem)] max-w-xl overflow-y-auto rounded-[20px] border border-[#E4E7EC] bg-white p-6 shadow-[0_20px_48px_-8px_rgba(15,34,61,0.22)] backdrop:bg-[#162032]/45 backdrop:backdrop-blur-xs sm:p-8"
      >
        <StatusPill label="Editorial handoff" tone="review" />
        <p className="mt-3 text-xs font-semibold uppercase tracking-wide text-[#697586]">
          Homepage / Revision {revision.number} / Version {revision.version}
        </p>
        <h2 id="submit-title" className="mt-1.5 font-display text-2xl font-bold text-[#162032]">
          Submit for review?
        </h2>
        <p id="submit-description" className="my-4 text-sm leading-relaxed text-[#4B5565]">
          The reviewer will receive this exact saved revision. It will be locked for review. Visitors will continue seeing the current published homepage.
        </p>
        <HeadlineComparison preview={preview} />
        {message && confirmOpen && (
          <p role="alert" className="mt-4 rounded-[10px] border border-[#863846]/35 bg-[#F7ECEE]/60 px-3.5 py-2.5 text-sm font-medium text-[#863846]">
            {message}
          </p>
        )}
        {needsSignIn && (
          <a href="/staff/sign-in" target="_blank" rel="noopener noreferrer" className="mt-4 inline-block text-sm font-semibold text-[#1E3A5F] underline">
            Sign in in a new tab
          </a>
        )}
        <div className="mt-6 flex flex-wrap gap-3">
          <button
            type="button"
            disabled={pending}
            onClick={close}
            className="flex-1 rounded-[10px] border border-[#CBD2DC] bg-white px-4 py-2.5 text-sm font-semibold text-[#162032] transition hover:bg-[#F7F8FA] disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={pending}
            onClick={submit}
            className="flex-1 rounded-[10px] bg-[#1E3A5F] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#152B47] disabled:opacity-50"
          >
            {pending ? "Submitting…" : `Submit revision ${revision.number}`}
          </button>
        </div>
      </dialog>
    </main>
  );
}
