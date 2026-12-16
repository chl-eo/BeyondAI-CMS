"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { previewPath, revisionStatusLabel } from "@/features/homepage/revision";
import type { StaffAnnouncementItem } from "@/server/announcements/service";
import type { PublishResult, ReleaseQueueData } from "@/server/homepage/publish";
import { RevisionComparison } from "./revision-comparison";

function formatTime(value: string) {
  return new Date(value).toLocaleString("en-SG", {
    timeZone: "Asia/Singapore",
    dateStyle: "medium",
    timeStyle: "short",
  }) + " SGT";
}

function createOperationId() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return "00000000-0000-4000-8000-000000000000";
}

export function ReleaseQueueScreen({
  initialData,
  approvedAnnouncements = [],
}: {
  initialData: ReleaseQueueData;
  approvedAnnouncements?: StaffAnnouncementItem[];
}) {
  const router = useRouter();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [operationId, setOperationId] = useState("");
  const [pending, setPending] = useState(false);
  const [statusMessage, setStatusMessage] = useState("");
  const [dialogError, setDialogError] = useState("");
  const [published, setPublished] = useState(false);
  const [staleError, setStaleError] = useState(initialData.stale);
  const dialog = useRef<HTMLDialogElement>(null);
  const item = initialData.approved;

  useEffect(() => {
    if (!confirmOpen) return;
    const previous = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    return () => { document.documentElement.style.overflow = previous; };
  }, [confirmOpen]);

  function openConfirm() {
    setDialogError("");
    setOperationId(createOperationId());
    setConfirmOpen(true);
    dialog.current?.showModal();
  }

  function closeConfirm() {
    if (pending) return;
    dialog.current?.close();
    setConfirmOpen(false);
  }

  async function publish() {
    if (!item || pending || !operationId) return;
    setPending(true);
    setDialogError("");
    try {
      const response = await fetch("/api/staff/homepage/publish", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          revisionId: item.id,
          version: item.version,
          expectedLiveRevisionId: initialData.live?.id ?? null,
          operationId,
          confirmed: true,
        }),
      });
      const result: PublishResult | { message?: string } = await response.json();
      if (response.ok && "kind" in result && (result.kind === "published" || result.kind === "alreadyPublished")) {
        setPublished(true);
        setStatusMessage(`Revision ${item.number} is now published and live on the public homepage.`);
        dialog.current?.close();
        setConfirmOpen(false);
        router.refresh();
        return;
      }
      if (response.status === 409) {
        setStaleError(true);
        setDialogError(("message" in result && result.message) || "This approval is out of date. Reload Approved releases.");
      } else {
        setDialogError(("message" in result && result.message) || "Could not verify publication. Retry to check its status.");
      }
    } catch {
      setDialogError("Could not verify publication. Retry to check its status. A retry will not duplicate the release.");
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
          Approved revisions stay private until you explicitly choose Publish now.
        </p>
      </section>

      {statusMessage && (
        <div role="status" className="border border-neutral-500 bg-neutral-100 p-4 text-sm font-medium">
          <p>{statusMessage}</p>
          <div className="mt-3 flex flex-wrap gap-4">
            <Link href="/" className="underline">View live homepage</Link>
            <Link href="/staff/history" className="underline">View history</Link>
          </div>
        </div>
      )}

      {item && !published ? (
        <section aria-label="Approved revision ready for release" className="border border-neutral-400 p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-neutral-200 pb-4">
            <div>
              <h2 className="text-xl font-semibold">Homepage · Revision {item.number}</h2>
              <p className="mt-1 text-sm text-neutral-600">
                Version {item.version}
                {item.approval ? ` · Approved by ${item.approval.actorName} · ${formatTime(item.approval.approvedAt)}` : ""}
              </p>
              {item.submission && (
                <p className="mt-1 text-xs text-neutral-600">
                  Submitted by {item.submission.actorName} · {formatTime(item.submission.submittedAt)}
                </p>
              )}
            </div>
            <span className="bg-neutral-200 px-3 py-1.5 text-sm font-semibold">Approved</span>
          </div>

          {staleError && (
            <div role="alert" className="mt-4 border border-neutral-500 bg-neutral-100 p-4 text-sm font-medium">
              <p>This approval is out of date. Reload to inspect the latest live homepage and queue.</p>
              <button type="button" onClick={() => router.refresh()} className="mt-3 border border-neutral-500 bg-white px-4 py-2 text-sm font-semibold">
                Reload releases
              </button>
            </div>
          )}

          <div className="mt-5">
            <h3 className="mb-3 text-base font-semibold">Changes going live</h3>
            <RevisionComparison
              diffs={initialData.diffs}
              liveLabel={initialData.live ? `Live · Revision ${initialData.live.number}` : "Live"}
              proposedLabel={`Approved · Revision ${item.number}`}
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
            <button
              type="button"
              disabled={staleError}
              onClick={openConfirm}
              className="bg-neutral-900 px-5 py-3 text-sm font-semibold text-white disabled:opacity-50"
            >
              Publish now
            </button>
          </div>
        </section>
      ) : !published ? (
        <section className="border border-neutral-300 p-5">
          <h2 className="font-semibold">No approved revisions awaiting release</h2>
          <p className="mt-2 text-sm text-neutral-600">
            {initialData.latestNumber && initialData.latestStatus
              ? `Latest revision: Revision ${initialData.latestNumber} · ${revisionStatusLabel(initialData.latestStatus, initialData.live?.number === initialData.latestNumber)}.`
              : "No revisions are currently queued for release."}
          </p>
          <div className="mt-4 flex flex-wrap gap-4 text-sm font-medium">
            {initialData.latestStatus === "IN_REVIEW" && (
              <Link href="/staff/reviews" className="underline">Open Review queue</Link>
            )}
            <Link href="/staff/history" className="underline">View history</Link>
          </div>
        </section>
      ) : null}

      {approvedAnnouncements.length > 0 && (
        <section aria-label="Approved announcements awaiting release" className="space-y-3">
          <h2 className="text-xl font-semibold">Approved announcements ({approvedAnnouncements.length})</h2>
          {approvedAnnouncements.map(notice => (
            <article key={notice.id} className="flex flex-wrap items-start justify-between gap-4 border border-neutral-400 p-5">
              <div className="min-w-0 flex-1 basis-52">
                <p className="text-xs font-semibold uppercase tracking-wide text-neutral-600">
                  Announcement · Revision {notice.latest.number} · Approved
                </p>
                <h3 className="mt-1 text-lg font-semibold">
                  <Link href="/staff/announcements" className="underline">{notice.latest.title}</Link>
                </h3>
                <p className="mt-2 whitespace-pre-wrap wrap-anywhere text-sm text-neutral-700">{notice.latest.summary}</p>
                {notice.latest.approval && (
                  <p className="mt-2 text-xs text-neutral-600">
                    Approved by {notice.latest.approval.actorName} · {formatTime(notice.latest.approval.createdAt)}
                  </p>
                )}
              </div>
              <Link href="/staff/announcements" className="bg-neutral-900 px-4 py-2.5 text-sm font-semibold text-white">
                Publish in Announcements
              </Link>
            </article>
          ))}
        </section>
      )}

      <dialog
        ref={dialog}
        aria-labelledby="publish-dialog-title"
        onClose={() => setConfirmOpen(false)}
        onCancel={event => { if (pending) event.preventDefault(); }}
        onClick={event => { if (!pending && event.target === event.currentTarget) closeConfirm(); }}
        className="m-auto max-h-[90dvh] w-[calc(100%_-_2rem)] max-w-xl overflow-y-auto border border-neutral-400 bg-white p-6 backdrop:bg-black/40 sm:p-8"
      >
        {item && (
          <div>
            <p className="text-sm font-semibold text-neutral-600">Homepage / Revision {item.number} / Version {item.version}</p>
            <h2 id="publish-dialog-title" className="mt-3 text-2xl font-semibold">Publish Revision {item.number}?</h2>
            <p className="mt-3 text-sm text-neutral-700">
              Visitors will immediately see Revision {item.number}.
              {initialData.live ? ` Revision ${initialData.live.number} will move to history.` : ""}
            </p>
            <div className="mt-4">
              <RevisionComparison
                diffs={initialData.diffs}
                liveLabel={initialData.live ? `Current live · Revision ${initialData.live.number}` : "Current live"}
                proposedLabel={`Publishing · Revision ${item.number}`}
              />
            </div>
            {dialogError && <p role="alert" className="mt-4 text-sm font-semibold">{dialogError}</p>}
            <div className="mt-6 flex flex-wrap gap-3">
              <button type="button" disabled={pending} onClick={closeConfirm} className="flex-1 border border-neutral-500 px-4 py-3 text-sm font-semibold disabled:opacity-50">
                Cancel
              </button>
              <button type="button" disabled={pending} onClick={publish} className="flex-1 bg-neutral-900 px-4 py-3 text-sm font-semibold text-white disabled:opacity-50">
                {pending ? "Publishing…" : `Confirm publish revision ${item.number}`}
              </button>
            </div>
          </div>
        )}
      </dialog>
    </div>
  );
}
