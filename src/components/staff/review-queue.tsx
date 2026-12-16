"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { AnnouncementBody } from "@/components/announcement-body";
import { hasAnnouncementFullContent } from "@/features/announcements/rich-text";
import { previewPath, reviewReasonLimit, revisionStatusLabel, validateReviewReason } from "@/features/homepage/revision";
import type { StaffAnnouncementItem } from "@/server/announcements/service";
import type { ReviewDecisionResult, ReviewQueueData } from "@/server/homepage/review";
import { RevisionComparison } from "./revision-comparison";
import { StatusPill } from "./status-pill";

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
    <div className="mt-6 space-y-6">
      <section
        aria-label="Live homepage summary"
        className="rounded-2xl border border-[#E4E7EC] bg-white p-5 shadow-[0_2px_12px_rgba(15,34,61,0.04)]"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-[#697586]">
              {initialData.live ? `Live homepage · Revision ${initialData.live.number}` : "No published homepage"}
            </p>
            {initialData.live && <p className="mt-1.5 wrap-anywhere text-sm font-medium text-[#162032]">{initialData.live.headline}</p>}
          </div>
          {initialData.live && <StatusPill label="Currently live" tone="live" />}
        </div>
        <p className="mt-2 text-xs text-[#697586]">
          Approval queues a revision in Approved releases. Only Publish now changes the live homepage.
        </p>
      </section>

      {statusMessage && (
        <div role="status" className="rounded-xl border border-[#E4E7EC] bg-white p-4 text-sm font-medium text-[#162032] shadow-xs">
          <p>{statusMessage}</p>
          {decided === "approved" && (
            <Link href="/staff/releases" className="mt-2 inline-block font-semibold text-[#1E3A5F] underline">
              Open Approved releases
            </Link>
          )}
        </div>
      )}

      {item && !decided ? (
        <section
          aria-label="Revision awaiting review"
          className="rounded-2xl border border-[#E4E7EC] bg-white p-5 shadow-[0_2px_12px_rgba(15,34,61,0.04)] sm:p-6"
        >
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E4E7EC] pb-4">
            <div>
              <h2 className="font-display text-xl font-semibold text-[#162032]">Homepage · Revision {item.number}</h2>
              <p className="mt-1 text-xs text-[#697586]">
                Version {item.version}
                {item.submission ? ` · Submitted by ${item.submission.actorName} · ${formatTime(item.submission.submittedAt)}` : ""}
              </p>
            </div>
            <StatusPill label="In review" tone="review" />
          </div>

          {initialData.stale && (
            <p role="alert" className="mt-4 rounded-[10px] border border-[#863846]/35 bg-[#F7ECEE]/60 p-4 text-sm font-medium text-[#863846]">
              The live homepage changed after this revision was submitted. Request changes so the editor can review against the current live page.
            </p>
          )}

          <div className="mt-5">
            <h3 className="mb-3 font-display text-base font-semibold text-[#162032]">Compare changes</h3>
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

          <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-[#E4E7EC] pt-5">
            <a href={previewPath(item)} className="text-sm font-semibold text-[#1E3A5F] hover:underline">
              Open full private preview
            </a>
            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={() => openDialog("requestChanges")}
                className="rounded-[10px] border border-[#CBD2DC] bg-white px-4 py-2.5 text-sm font-semibold text-[#863846] transition hover:bg-[#F7ECEE]/50"
              >
                Request changes
              </button>
              <button
                type="button"
                disabled={initialData.stale}
                onClick={() => openDialog("approve")}
                className="rounded-[10px] bg-[#1E3A5F] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#152B47] disabled:opacity-45"
              >
                Approve revision
              </button>
            </div>
          </div>
        </section>
      ) : !decided ? (
        <section className="rounded-2xl border border-[#E4E7EC] bg-white p-6 shadow-[0_2px_12px_rgba(15,34,61,0.04)]">
          <h2 className="font-display text-base font-semibold text-[#162032]">No homepage items waiting for review</h2>
          <p className="mt-1.5 text-sm text-[#697586]">
            {initialData.latestNumber && initialData.latestStatus
              ? `Latest revision: Revision ${initialData.latestNumber} · ${revisionStatusLabel(initialData.latestStatus, initialData.live?.number === initialData.latestNumber)}.`
              : "No revisions have been submitted yet."}
          </p>
          <div className="mt-4 flex flex-wrap gap-3 text-sm font-semibold">
            {initialData.latestStatus === "APPROVED" && (
              <Link href="/staff/releases" className="text-[#1E3A5F] hover:underline">Open Approved releases</Link>
            )}
            <Link href="/staff/history" className="text-[#4B5565] hover:text-[#162032] hover:underline">View history</Link>
          </div>
        </section>
      ) : null}

      {pendingAnnouncements.length > 0 && (
        <section aria-label="Announcements awaiting review" className="space-y-3">
          <h2 className="font-display text-lg font-semibold text-[#162032]">
            Announcements awaiting review ({pendingAnnouncements.length})
          </h2>
          {pendingAnnouncements.map(notice => (
            <article
              key={notice.id}
              className="flex flex-wrap items-start justify-between gap-4 rounded-2xl border border-[#E4E7EC] bg-white p-5 shadow-[0_2px_12px_rgba(15,34,61,0.04)]"
            >
              <div className="min-w-0 flex-1 basis-52">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-xs font-semibold uppercase tracking-wide text-[#697586]">
                    Announcement · Revision {notice.latest.number}
                  </p>
                  <StatusPill label="In review" tone="review" />
                </div>
                <h3 className="mt-1.5 font-display text-base font-semibold text-[#162032]">
                  <Link href="/staff/announcements" className="hover:underline">
                    {notice.latest.title}
                  </Link>
                </h3>
                <p className="mt-1.5 whitespace-pre-wrap wrap-anywhere text-sm text-[#4B5565]">
                  {notice.latest.summary}
                </p>
                {hasAnnouncementFullContent(notice.latest.fullContent) && (
                  <details className="mt-3 rounded-xl border border-[#E4E7EC] bg-[#F7F8FA] px-4 py-2.5">
                    <summary className="cursor-pointer text-xs font-semibold uppercase tracking-wide text-[#1E3A5F]">
                      Preview full information
                    </summary>
                    <div className="mt-2.5 rounded-[10px] border border-[#E4E7EC] bg-white p-3.5">
                      <AnnouncementBody html={notice.latest.fullContent} mode="staff" />
                    </div>
                  </details>
                )}
                {notice.latest.submission && (
                  <p className="mt-2 text-xs text-[#697586]">
                    Submitted by {notice.latest.submission.actorName} · {formatTime(notice.latest.submission.createdAt)}
                  </p>
                )}
              </div>
              <Link
                href="/staff/announcements"
                className="rounded-[10px] bg-[#1E3A5F] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#152B47]"
              >
                Open in Announcements
              </Link>
            </article>
          ))}
        </section>
      )}

      <section className="border-t border-[#E4E7EC] pt-4 text-xs text-[#697586]">
        <h2 className="font-semibold text-[#162032]">Unavailable for review</h2>
        <p className="mt-1">Replaced revisions, returned drafts and your own submissions cannot be approved.</p>
      </section>

      <dialog
        ref={dialog}
        aria-labelledby="review-dialog-title"
        onClose={() => setMode(null)}
        onCancel={event => { if (pending) event.preventDefault(); }}
        onClick={event => { if (!pending && event.target === event.currentTarget) closeDialog(); }}
        className="m-auto max-h-[90dvh] w-[calc(100%_-_2rem)] max-w-xl overflow-y-auto rounded-[20px] border border-[#E4E7EC] bg-white p-6 shadow-[0_20px_48px_-8px_rgba(15,34,61,0.22)] backdrop:bg-[#162032]/45 backdrop:backdrop-blur-xs sm:p-8"
      >
        {mode === "requestChanges" && item && (
          <form onSubmit={submitDecision} noValidate>
            <StatusPill label="Return for revision" tone="changes" />
            <p className="mt-3 text-xs font-semibold uppercase tracking-wide text-[#697586]">
              Homepage / Revision {item.number} / Version {item.version}
            </p>
            <h2 id="review-dialog-title" className="mt-1.5 font-display text-2xl font-bold text-[#162032]">
              Request changes
            </h2>
            <p className="mt-2.5 text-sm leading-relaxed text-[#4B5565]">
              Explain what the editor should revise. Revision {item.number} will stay locked as Changes requested and the public homepage remains unchanged.
            </p>
            <div className="mt-5 flex items-baseline justify-between gap-2">
              <label htmlFor="review-reason" className="block text-sm font-semibold text-[#162032]">
                Reason (required)
              </label>
              <p id="review-reason-count" className="text-xs text-[#697586]">
                {Array.from(reason.trim()).length} / {reviewReasonLimit} characters
              </p>
            </div>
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
              className={`mt-1.5 w-full rounded-[10px] border bg-white p-3 text-sm text-[#162032] outline-none transition focus:ring-2 disabled:bg-[#F7F8FA] ${
                reasonError
                  ? "border-[#863846] focus:border-[#863846] focus:ring-[#863846]/15"
                  : "border-[#CBD2DC] focus:border-[#1E3A5F] focus:ring-[#1E3A5F]/15"
              }`}
            />
            {reasonError && <p id="review-reason-error" role="alert" className="mt-2 text-sm font-medium text-[#863846]">{reasonError}</p>}
            {dialogError && <p role="alert" className="mt-3 text-sm font-medium text-[#863846]">{dialogError}</p>}
            <div className="mt-6 flex flex-wrap gap-3">
              <button
                type="button"
                disabled={pending}
                onClick={closeDialog}
                className="flex-1 rounded-[10px] border border-[#CBD2DC] bg-white px-4 py-2.5 text-sm font-semibold text-[#162032] transition hover:bg-[#F7F8FA] disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={pending}
                className="flex-1 rounded-[10px] bg-[#1E3A5F] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#152B47] disabled:opacity-50"
              >
                {pending ? "Sending…" : "Send change request"}
              </button>
            </div>
          </form>
        )}

        {mode === "approve" && item && (
          <div>
            <StatusPill label="Queue for release" tone="approved" />
            <p className="mt-3 text-xs font-semibold uppercase tracking-wide text-[#697586]">
              Homepage / Revision {item.number} / Version {item.version}
            </p>
            <h2 id="review-dialog-title" className="mt-1.5 font-display text-2xl font-bold text-[#162032]">
              Approve Revision {item.number}?
            </h2>
            <p className="mt-2.5 text-sm leading-relaxed text-[#4B5565]">
              {initialData.live ? `Revision ${initialData.live.number} stays live.` : "No public homepage will be changed."} This revision will move to Approved releases until you explicitly choose Publish now.
            </p>
            {dialogError && <p role="alert" className="mt-4 text-sm font-medium text-[#863846]">{dialogError}</p>}
            <div className="mt-6 flex flex-wrap gap-3">
              <button
                type="button"
                disabled={pending}
                onClick={closeDialog}
                className="flex-1 rounded-[10px] border border-[#CBD2DC] bg-white px-4 py-2.5 text-sm font-semibold text-[#162032] transition hover:bg-[#F7F8FA] disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={pending}
                onClick={() => submitDecision()}
                className="flex-1 rounded-[10px] bg-[#1E3A5F] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#152B47] disabled:opacity-50"
              >
                {pending ? "Approving…" : `Confirm approve revision ${item.number}`}
              </button>
            </div>
          </div>
        )}
      </dialog>
    </div>
  );
}
