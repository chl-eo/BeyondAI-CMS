"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { AnnouncementBody } from "@/components/announcement-body";
import { hasAnnouncementFullContent } from "@/features/announcements/rich-text";
import { previewPath, revisionStatusLabel } from "@/features/homepage/revision";
import type { StaffAnnouncementItem } from "@/server/announcements/service";
import type { PublishResult, ReleaseQueueData } from "@/server/homepage/publish";
import { RevisionComparison } from "./revision-comparison";
import { StatusPill } from "./status-pill";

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
          Approved revisions stay private until you explicitly choose Publish now.
        </p>
      </section>

      {statusMessage && (
        <div role="status" className="rounded-xl border border-[#E4E7EC] bg-white p-4 text-sm font-medium text-[#162032] shadow-xs">
          <p>{statusMessage}</p>
          <div className="mt-2.5 flex flex-wrap gap-4 text-sm font-semibold">
            <Link href="/" className="text-[#1E3A5F] hover:underline">View live homepage</Link>
            <Link href="/staff/history" className="text-[#4B5565] hover:text-[#162032] hover:underline">View history</Link>
          </div>
        </div>
      )}

      {item && !published ? (
        <section
          aria-label="Approved revision ready for release"
          className="rounded-2xl border border-[#E4E7EC] bg-white p-5 shadow-[0_2px_12px_rgba(15,34,61,0.04)] sm:p-6"
        >
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E4E7EC] pb-4">
            <div>
              <h2 className="font-display text-xl font-semibold text-[#162032]">Homepage · Revision {item.number}</h2>
              <p className="mt-1 text-xs text-[#697586]">
                Version {item.version}
                {item.approval ? ` · Approved by ${item.approval.actorName} · ${formatTime(item.approval.approvedAt)}` : ""}
              </p>
              {item.submission && (
                <p className="mt-0.5 text-xs text-[#697586]">
                  Submitted by {item.submission.actorName} · {formatTime(item.submission.submittedAt)}
                </p>
              )}
            </div>
            <StatusPill label="Approved" tone="approved" />
          </div>

          {staleError && (
            <div role="alert" className="mt-4 rounded-[10px] border border-[#863846]/35 bg-[#F7ECEE]/60 p-4 text-sm font-medium text-[#863846]">
              <p>This approval is out of date. Reload to inspect the latest live homepage and queue.</p>
              <button
                type="button"
                onClick={() => router.refresh()}
                className="mt-3 rounded-[10px] border border-[#CBD2DC] bg-white px-4 py-2 text-sm font-semibold text-[#162032]"
              >
                Reload releases
              </button>
            </div>
          )}

          <div className="mt-5">
            <h3 className="mb-3 font-display text-base font-semibold text-[#162032]">Changes going live</h3>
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

          <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-[#E4E7EC] pt-5">
            <a href={previewPath(item)} className="text-sm font-semibold text-[#1E3A5F] hover:underline">
              Open full private preview
            </a>
            <button
              type="button"
              disabled={staleError}
              onClick={openConfirm}
              className="rounded-[10px] bg-[#1E3A5F] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#152B47] disabled:opacity-45"
            >
              Publish now
            </button>
          </div>
        </section>
      ) : !published ? (
        <section className="rounded-2xl border border-[#E4E7EC] bg-white p-6 shadow-[0_2px_12px_rgba(15,34,61,0.04)]">
          <h2 className="font-display text-base font-semibold text-[#162032]">No approved revisions awaiting release</h2>
          <p className="mt-1.5 text-sm text-[#697586]">
            {initialData.latestNumber && initialData.latestStatus
              ? `Latest revision: Revision ${initialData.latestNumber} · ${revisionStatusLabel(initialData.latestStatus, initialData.live?.number === initialData.latestNumber)}.`
              : "No revisions are currently queued for release."}
          </p>
          <div className="mt-4 flex flex-wrap gap-3 text-sm font-semibold">
            {initialData.latestStatus === "IN_REVIEW" && (
              <Link href="/staff/reviews" className="text-[#1E3A5F] hover:underline">Open Review queue</Link>
            )}
            <Link href="/staff/history" className="text-[#4B5565] hover:text-[#162032] hover:underline">View history</Link>
          </div>
        </section>
      ) : null}

      {approvedAnnouncements.length > 0 && (
        <section aria-label="Approved announcements awaiting release" className="space-y-3">
          <h2 className="font-display text-lg font-semibold text-[#162032]">
            Approved announcements ({approvedAnnouncements.length})
          </h2>
          {approvedAnnouncements.map(notice => (
            <article
              key={notice.id}
              className="flex flex-wrap items-start justify-between gap-4 rounded-2xl border border-[#E4E7EC] bg-white p-5 shadow-[0_2px_12px_rgba(15,34,61,0.04)]"
            >
              <div className="min-w-0 flex-1 basis-52">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-xs font-semibold uppercase tracking-wide text-[#697586]">
                    Announcement · Revision {notice.latest.number}
                  </p>
                  <StatusPill label="Approved" tone="approved" />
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
                {notice.latest.approval && (
                  <p className="mt-2 text-xs text-[#697586]">
                    Approved by {notice.latest.approval.actorName} · {formatTime(notice.latest.approval.createdAt)}
                  </p>
                )}
              </div>
              <Link
                href="/staff/announcements"
                className="rounded-[10px] bg-[#1E3A5F] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#152B47]"
              >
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
        className="m-auto max-h-[90dvh] w-[calc(100%_-_2rem)] max-w-xl overflow-y-auto rounded-[20px] border border-[#E4E7EC] bg-white p-6 shadow-[0_20px_48px_-8px_rgba(15,34,61,0.22)] backdrop:bg-[#162032]/45 backdrop:backdrop-blur-xs sm:p-8"
      >
        {item && (
          <div>
            <StatusPill label="Explicit release confirmation" tone="approved" />
            <p className="mt-3 text-xs font-semibold uppercase tracking-wide text-[#697586]">
              Homepage / Revision {item.number} / Version {item.version}
            </p>
            <h2 id="publish-dialog-title" className="mt-1.5 font-display text-2xl font-bold text-[#162032]">
              Publish Revision {item.number}?
            </h2>
            <p className="mt-2.5 text-sm leading-relaxed text-[#4B5565]">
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
            {dialogError && <p role="alert" className="mt-4 text-sm font-medium text-[#863846]">{dialogError}</p>}
            <div className="mt-6 flex flex-wrap gap-3">
              <button
                type="button"
                disabled={pending}
                onClick={closeConfirm}
                className="flex-1 rounded-[10px] border border-[#CBD2DC] bg-white px-4 py-2.5 text-sm font-semibold text-[#162032] transition hover:bg-[#F7F8FA] disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={pending}
                onClick={publish}
                className="flex-1 rounded-[10px] bg-[#1E3A5F] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#152B47] disabled:opacity-50"
              >
                {pending ? "Publishing…" : `Confirm publish revision ${item.number}`}
              </button>
            </div>
          </div>
        )}
      </dialog>
    </div>
  );
}
