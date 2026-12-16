"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { previewPath, reviewReasonLimit, revisionStatusLabel, validateReviewReason } from "@/features/homepage/revision";
import type { StaffAnnouncementItem } from "@/server/announcements/service";
import type { ReviewDecisionResult, ReviewQueueData } from "@/server/homepage/review";
import { RevisionComparison } from "./revision-comparison";

function formatTime(value: string) {
  return new Date(value).toLocaleString("en-SG", {
    timeZone: "Asia/Singapore",
    dateStyle: "medium",
    timeStyle: "short",
  }) + " SGT";
}

export function ReviewQueueScreen({
  initialData,
  pendingAnnouncements = [],
}: {
  initialData: ReviewQueueData;
  pendingAnnouncements?: StaffAnnouncementItem[];
}) {
  const router = useRouter();
  const [mode, setMode] = useState<"approve" | "requestChanges" | null>(null);
  const [reason, setReason] = useState("");
  const [reasonError, setReasonError] = useState("");
  const [pending, setPending] = useState(false);
  const [statusMessage, setStatusMessage] = useState("");
  const [dialogError, setDialogError] = useState("");
  const [decided, setDecided] = useState<"approved" | "returned" | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const reasonInput = useRef<HTMLTextAreaElement>(null);
  const item = initialData.pending;

  useEffect(() => {
    if (!mode) return;
    const previous = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    return () => { document.documentElement.style.overflow = previous; };
  }, [mode]);

  function openDialog(nextMode: "approve" | "requestChanges") {
    setDialogError("");
    setReasonError("");
    setMode(nextMode);
    dialog.current?.showModal();
  }

  function closeDialog() {
    if (pending) return;
    dialog.current?.close();
    setMode(null);
    setDialogError("");
  }

  async function submitDecision(event?: FormEvent) {
    event?.preventDefault();
    if (!item || !mode || pending) return;
    if (mode === "requestChanges") {
      const checked = validateReviewReason(reason);
      if (!checked.valid) {
        setReasonError(checked.message);
        reasonInput.current?.focus();
        return;
      }
    }
    setPending(true);
    setDialogError("");
    setReasonError("");
    try {
      const response = await fetch("/api/staff/homepage/review", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          revisionId: item.id,
          version: item.version,
          expectedLiveRevisionId: initialData.live?.id ?? null,
          decision: mode,
          ...(mode === "requestChanges" ? { reason } : {}),
          confirmed: true,
        }),
      });
      const result: ReviewDecisionResult | { message?: string; field?: string } = await response.json();
      if (response.ok && "kind" in result) {
        if (result.kind === "approved" || result.kind === "alreadyApproved") {
          setDecided("approved");
          setStatusMessage(`Revision ${item.number} approved and queued for release. The live homepage is unchanged.`);
          dialog.current?.close();
          setMode(null);
          router.refresh();
          return;
        }
        if (result.kind === "returned" || result.kind === "alreadyReturned") {
          setDecided("returned");
          setStatusMessage(`Changes requested for Revision ${item.number}. The live homepage is unchanged.`);
          dialog.current?.close();
          setMode(null);
          router.refresh();
          return;
        }
      }
      if (response.status === 400 && "field" in result && result.field === "reason") {
        setReasonError(result.message || "Enter a reason describing the changes needed.");
        reasonInput.current?.focus();
      } else {
        setDialogError(("message" in result && result.message) || "Could not record the review decision. Reload the queue to check its status.");
      }
    } catch {
      setDialogError("Could not record the review decision. Retry or reload the queue to check its status.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="mt-8 space-y-6">
      <section aria-label="Live homepage summary" className="border border-neutral-300 bg-neutral-100 p-5">
        <p className="text-sm font-semibold text-neutral-700">
          {initialData.live ? `Live homepage · Revision ${initialData.live.number}` : "No published homepage"}
        </p>
        {initialData.live && <p className="mt-2 wrap-anywhere text-sm">{initialData.live.headline}</p>}
        <p className="mt-2 text-sm text-neutral-600">
          Approval queues a revision in Approved releases. Only Publish now changes the live homepage.
        </p>
      </section>

      {statusMessage && (
        <div role="status" className="border border-neutral-500 bg-neutral-100 p-4 text-sm font-medium">
          <p>{statusMessage}</p>
          {decided === "approved" && (
            <Link href="/staff/releases" className="mt-2 inline-block underline">Open Approved releases</Link>
          )}
        </div>
      )}

      {item && !decided ? (
        <section aria-label="Revision awaiting review" className="border border-neutral-400 p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-neutral-200 pb-4">
            <div>
              <h2 className="text-xl font-semibold">Homepage · Revision {item.number}</h2>
              <p className="mt-1 text-sm text-neutral-600">
                Version {item.version}
                {item.submission ? ` · Submitted by ${item.submission.actorName} · ${formatTime(item.submission.submittedAt)}` : ""}
              </p>
            </div>
            <span className="bg-neutral-200 px-3 py-1.5 text-sm font-semibold">In review</span>
          </div>

          {initialData.stale && (
            <p role="alert" className="mt-4 border border-neutral-500 bg-neutral-100 p-4 text-sm font-medium">
              The live homepage changed after this revision was submitted. Request changes so the editor can review against the current live page.
            </p>
          )}

          <div className="mt-5">
            <h3 className="mb-3 text-base font-semibold">Compare changes</h3>
            <RevisionComparison
              diffs={initialData.diffs}
              liveLabel={initialData.live ? `Live · Revision ${initialData.live.number}` : "Live"}
              proposedLabel={`Proposed · Revision ${item.number}`}
              liveWelcomePhotoAssetId={initialData.live?.welcomePhotoAssetId}
              proposedWelcomePhotoAssetId={item.welcomePhotoAssetId}
              liveWelcomeAlt={initialData.live?.content.welcomePhotoAlt}
              proposedWelcomeAlt={item.content.welcomePhotoAlt}
              livePhotoAssetId={initialData.live?.photoAssetId}
              proposedPhotoAssetId={item.photoAssetId}
              liveAlt={initialData.live?.content.campusPhotoAlt}
              proposedAlt={item.content.campusPhotoAlt}
            />
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-neutral-200 pt-5">
            <a href={previewPath(item)} className="text-sm font-semibold underline">Open full private preview</a>
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => openDialog("requestChanges")}
                className="border border-neutral-500 bg-white px-4 py-3 text-sm font-semibold"
              >
                Request changes
              </button>
              <button
                type="button"
                disabled={initialData.stale}
                onClick={() => openDialog("approve")}
                className="bg-neutral-900 px-5 py-3 text-sm font-semibold text-white disabled:opacity-50"
              >
                Approve revision
              </button>
            </div>
          </div>
        </section>
      ) : !decided ? (
        <section className="border border-neutral-300 p-5">
          <h2 className="font-semibold">No homepage items waiting for review</h2>
          <p className="mt-2 text-sm text-neutral-600">
            {initialData.latestNumber && initialData.latestStatus
              ? `Latest revision: Revision ${initialData.latestNumber} · ${revisionStatusLabel(initialData.latestStatus, initialData.live?.number === initialData.latestNumber)}.`
              : "No revisions have been submitted yet."}
          </p>
          <div className="mt-4 flex flex-wrap gap-4 text-sm font-medium">
            {initialData.latestStatus === "APPROVED" && (
              <Link href="/staff/releases" className="underline">Open Approved releases</Link>
            )}
            <Link href="/staff/history" className="underline">View history</Link>
          </div>
        </section>
      ) : null}

      {pendingAnnouncements.length > 0 && (
        <section aria-label="Announcements awaiting review" className="space-y-3">
          <h2 className="text-xl font-semibold">Announcements awaiting review ({pendingAnnouncements.length})</h2>
          {pendingAnnouncements.map(notice => (
            <article key={notice.id} className="flex flex-wrap items-start justify-between gap-4 border border-neutral-400 p-5">
              <div className="min-w-0 flex-1 basis-52">
                <p className="text-xs font-semibold uppercase tracking-wide text-neutral-600">
                  Announcement · Revision {notice.latest.number} · In review
                </p>
                <h3 className="mt-1 text-lg font-semibold">
                  <Link href="/staff/announcements" className="underline">{notice.latest.title}</Link>
                </h3>
                <p className="mt-2 whitespace-pre-wrap wrap-anywhere text-sm text-neutral-700">{notice.latest.summary}</p>
                {notice.latest.submission && (
                  <p className="mt-2 text-xs text-neutral-600">
                    Submitted by {notice.latest.submission.actorName} · {formatTime(notice.latest.submission.createdAt)}
                  </p>
                )}
              </div>
              <Link href="/staff/announcements" className="bg-neutral-900 px-4 py-2.5 text-sm font-semibold text-white">
                Open in Announcements
              </Link>
            </article>
          ))}
        </section>
      )}

      <section className="border-t border-neutral-200 pt-4 text-sm text-neutral-600">
        <h2 className="font-semibold text-neutral-900">Unavailable for review</h2>
        <p className="mt-1">Replaced revisions, returned drafts and your own submissions cannot be approved.</p>
      </section>

      <dialog
        ref={dialog}
        aria-labelledby="review-dialog-title"
        onClose={() => setMode(null)}
        onCancel={event => { if (pending) event.preventDefault(); }}
        onClick={event => { if (!pending && event.target === event.currentTarget) closeDialog(); }}
        className="m-auto max-h-[90dvh] w-[calc(100%_-_2rem)] max-w-xl overflow-y-auto border border-neutral-400 bg-white p-6 backdrop:bg-black/40 sm:p-8"
      >
        {mode === "requestChanges" && item && (
          <form onSubmit={submitDecision} noValidate>
            <p className="text-sm font-semibold text-neutral-600">Homepage / Revision {item.number} / Version {item.version}</p>
            <h2 id="review-dialog-title" className="mt-3 text-2xl font-semibold">Request changes</h2>
            <p className="mt-3 text-sm text-neutral-700">
              Explain what the editor should revise. Revision {item.number} will stay locked as Changes requested and the public homepage remains unchanged.
            </p>
            <label htmlFor="review-reason" className="mt-5 block text-sm font-semibold">Reason (required)</label>
            <textarea
              ref={reasonInput}
              id="review-reason"
              name="reason"
              rows={4}
              value={reason}
              disabled={pending}
              aria-invalid={Boolean(reasonError)}
              aria-describedby={reasonError ? "review-reason-count review-reason-error" : "review-reason-count"}
              onChange={event => { setReason(event.target.value); setReasonError(""); }}
              className="mt-2 w-full border border-neutral-400 p-3 text-sm disabled:bg-neutral-100"
            />
            <p id="review-reason-count" className="mt-1 text-xs text-neutral-600">
              {Array.from(reason.trim()).length} / {reviewReasonLimit} characters
            </p>
            {reasonError && <p id="review-reason-error" role="alert" className="mt-2 text-sm font-semibold">{reasonError}</p>}
            {dialogError && <p role="alert" className="mt-3 text-sm font-semibold">{dialogError}</p>}
            <div className="mt-6 flex flex-wrap gap-3">
              <button type="button" disabled={pending} onClick={closeDialog} className="flex-1 border border-neutral-500 px-4 py-3 text-sm font-semibold disabled:opacity-50">
                Cancel
              </button>
              <button type="submit" disabled={pending} className="flex-1 bg-neutral-900 px-4 py-3 text-sm font-semibold text-white disabled:opacity-50">
                {pending ? "Sending…" : "Send change request"}
              </button>
            </div>
          </form>
        )}

        {mode === "approve" && item && (
          <div>
            <p className="text-sm font-semibold text-neutral-600">Homepage / Revision {item.number} / Version {item.version}</p>
            <h2 id="review-dialog-title" className="mt-3 text-2xl font-semibold">Approve Revision {item.number}?</h2>
            <p className="mt-3 text-sm text-neutral-700">
              {initialData.live ? `Revision ${initialData.live.number} stays live.` : "No public homepage will be changed."} This revision will move to Approved releases until you explicitly choose Publish now.
            </p>
            {dialogError && <p role="alert" className="mt-4 text-sm font-semibold">{dialogError}</p>}
            <div className="mt-6 flex flex-wrap gap-3">
              <button type="button" disabled={pending} onClick={closeDialog} className="flex-1 border border-neutral-500 px-4 py-3 text-sm font-semibold disabled:opacity-50">
                Cancel
              </button>
              <button type="button" disabled={pending} onClick={() => submitDecision()} className="flex-1 bg-neutral-900 px-4 py-3 text-sm font-semibold text-white disabled:opacity-50">
                {pending ? "Approving…" : `Confirm approve revision ${item.number}`}
              </button>
            </div>
          </div>
        )}
      </dialog>
    </div>
  );
}
