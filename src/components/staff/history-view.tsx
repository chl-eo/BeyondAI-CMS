"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { announcementStatusLabel } from "@/features/announcements/rules";
import { diffHomepageContent } from "@/features/homepage/content";
import {
  eventKindLabel,
  previewPath,
  reviewReasonLimit,
  revisionStatusLabel,
  validateReviewReason,
} from "@/features/homepage/revision";
import type { AnnouncementHistoryData, AnnouncementHistoryRevision } from "@/server/announcements/service";
import type { HistoryRevisionItem, HomepageHistoryData, RestoreResult } from "@/server/homepage/history";
import { RevisionComparison } from "./revision-comparison";
import { StatusPill, toneForStatus } from "./status-pill";

function formatTime(value: string) {
  return new Date(value).toLocaleString("en-SG", {
    timeZone: "Asia/Singapore",
    dateStyle: "medium",
    timeStyle: "short",
  }) + " SGT";
}

type TimelineEntry = {
  id: string;
  scope: "Homepage" | "Announcement";
  heading: string;
  actorName: string;
  version: number;
  note: string | null;
  createdAt: string;
};

type RevertTarget =
  | { kind: "homepage"; fromRevision: HistoryRevisionItem; targetId: string; targetNumber: number }
  | { kind: "announcement"; fromRevision: AnnouncementHistoryRevision; targetId: string; targetNumber: number };

export function HistoryView({
  initialData,
  announcementHistory,
  canRestore,
  canRevert = false,
}: {
  initialData: HomepageHistoryData;
  announcementHistory: AnnouncementHistoryData;
  canRestore: boolean;
  canRevert?: boolean;
}) {
  const router = useRouter();
  const [compareTarget, setCompareTarget] = useState<HistoryRevisionItem | null>(null);
  const [restoreTarget, setRestoreTarget] = useState<HistoryRevisionItem | null>(null);
  const [revertTarget, setRevertTarget] = useState<RevertTarget | null>(null);
  const [revertReason, setRevertReason] = useState("");
  const [revertReasonError, setRevertReasonError] = useState("");
  const [pending, setPending] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [statusMessage, setStatusMessage] = useState("");
  const restoreDialog = useRef<HTMLDialogElement>(null);
  const revertDialog = useRef<HTMLDialogElement>(null);
  const revertReasonInput = useRef<HTMLTextAreaElement>(null);
  const compareDialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    if (!restoreTarget && !compareTarget && !revertTarget) return;
    const previous = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    return () => { document.documentElement.style.overflow = previous; };
  }, [restoreTarget, compareTarget, revertTarget]);

  const timeline: TimelineEntry[] = [
    ...initialData.events.map(event => ({
      id: `hp-${event.id}`,
      scope: "Homepage" as const,
      heading: `Homepage · Revision ${event.revisionNumber} · ${eventKindLabel(event.kind)}`,
      actorName: event.actorName,
      version: event.revisionVersion,
      note: event.note,
      createdAt: event.createdAt,
    })),
    ...announcementHistory.events.map(event => ({
      id: `an-${event.id}`,
      scope: "Announcement" as const,
      heading: `Announcement · ${event.title} (Rev ${event.revisionNumber}) · ${eventKindLabel(event.kind)}`,
      actorName: event.actorName,
      version: event.revisionVersion,
      note: event.note,
      createdAt: event.createdAt,
    })),
  ].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  function openCompare(revision: HistoryRevisionItem) {
    setCompareTarget(revision);
    compareDialog.current?.showModal();
  }

  function closeCompare() {
    compareDialog.current?.close();
    setCompareTarget(null);
  }

  function openRestore(revision: HistoryRevisionItem) {
    setErrorMessage("");
    setRestoreTarget(revision);
    restoreDialog.current?.showModal();
  }

  function closeRestore() {
    if (pending) return;
    restoreDialog.current?.close();
    setRestoreTarget(null);
  }

  function openRevert(target: RevertTarget) {
    setErrorMessage("");
    setRevertReason("");
    setRevertReasonError("");
    setRevertTarget(target);
    revertDialog.current?.showModal();
  }

  function closeRevert() {
    if (pending) return;
    revertDialog.current?.close();
    setRevertTarget(null);
    setRevertReason("");
    setRevertReasonError("");
    setErrorMessage("");
  }

  async function confirmRevert(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!revertTarget || pending) return;
    const checked = validateReviewReason(revertReason);
    if (!checked.valid) {
      setRevertReasonError(checked.message);
      revertReasonInput.current?.focus();
      return;
    }

    setPending(true);
    setErrorMessage("");
    setRevertReasonError("");
    try {
      const endpoint = revertTarget.kind === "homepage"
        ? "/api/staff/homepage/revert"
        : "/api/staff/announcements/revert";
      const payload = revertTarget.kind === "homepage"
        ? {
            sourceRevisionId: revertTarget.targetId,
            reason: checked.reason,
            confirmed: true,
          }
        : {
            announcementId: revertTarget.fromRevision.announcementId,
            sourceRevisionId: revertTarget.targetId,
            reason: checked.reason,
            confirmed: true,
          };

      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const result: { message?: string; field?: string } = await response.json();
      if (!response.ok) {
        if (response.status === 400 && result.field === "reason") {
          setRevertReasonError(result.message || "Enter why you are reverting and what to change.");
          revertReasonInput.current?.focus();
        } else {
          setErrorMessage(result.message || "Could not revert this version for the editor.");
        }
        return;
      }

      const confirmationText = revertTarget.kind === "homepage"
        ? `Live homepage reverted from Revision ${revertTarget.fromRevision.number} to Revision ${revertTarget.targetNumber}, and your change notes were sent to the editor.`
        : `"${revertTarget.fromRevision.title}" reverted from Revision ${revertTarget.fromRevision.number} to Revision ${revertTarget.targetNumber}, and your change notes were sent to the editor.`;
      revertDialog.current?.close();
      setRevertTarget(null);
      setRevertReason("");
      setStatusMessage(confirmationText);
      router.refresh();
    } catch {
      setErrorMessage("Could not revert this version. Please try again.");
    } finally {
      setPending(false);
    }
  }

  async function confirmRestore() {
    if (!restoreTarget || pending) return;
    setPending(true);
    setErrorMessage("");
    try {
      const response = await fetch("/api/staff/homepage/restore", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sourceRevisionId: restoreTarget.id, confirmed: true }),
      });
      const result: RestoreResult | { message?: string } = await response.json();
      if (response.ok && "kind" in result && result.kind === "restored") {
        restoreDialog.current?.close();
        setRestoreTarget(null);
        setStatusMessage(`Created Draft Revision ${result.draft.number} from Revision ${result.sourceRevisionNumber}. The live homepage is unchanged.`);
        router.push("/staff/homepage");
        return;
      }
      setErrorMessage(("message" in result && result.message) || "Could not restore this revision.");
    } catch {
      setErrorMessage("Could not restore this revision. Please try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="mt-6 space-y-8">
      {statusMessage && (
        <div role="status" className="rounded-xl border border-[#E4E7EC] bg-white p-4 text-sm font-medium text-[#162032] shadow-xs">
          <p>{statusMessage}</p>
          {canRestore && (
            <Link href="/staff/homepage" className="mt-2 inline-block font-semibold text-[#1E3A5F] hover:underline">
              Open homepage editor
            </Link>
          )}
        </div>
      )}

      <section
        aria-label="Homepage revisions"
        className="rounded-2xl border border-[#E4E7EC] bg-white p-5 shadow-[0_2px_12px_rgba(15,34,61,0.04)] sm:p-6"
      >
        <div className="mb-4 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-lg font-semibold text-[#162032]">Homepage revisions</h2>
            {canRevert && (
              <p className="mt-0.5 text-xs text-[#697586]">
                The current live version and the last 2 published versions can revert to their previous version.
              </p>
            )}
          </div>
          <Link
            href="/"
            className="rounded-[10px] border border-[#CBD2DC] bg-white px-3.5 py-2 text-xs font-semibold text-[#162032] transition hover:bg-[#F7F8FA]"
          >
            View live homepage
          </Link>
        </div>

        {initialData.revisions.length ? (
          <ul className="space-y-2.5">
            {initialData.revisions.map(revision => {
              const statusText = revisionStatusLabel(revision.status, revision.isLive);
              return (
                <li
                  key={revision.id}
                  className="rounded-[12px] border border-[#E4E7EC] bg-[#F7F8FA] p-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="min-w-0 flex-1 basis-60">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-sm font-semibold text-[#162032]">Revision {revision.number}</h3>
                        <StatusPill label={statusText} tone={toneForStatus(revision.status, revision.isLive)} />
                      </div>
                      <p className="mt-1.5 wrap-anywhere text-sm text-[#4B5565]">{revision.headline}</p>
                      <p className="mt-1 text-xs text-[#697586]">
                        Version {revision.version} · Saved {formatTime(revision.savedAt)}
                        {revision.restoredFromNumber ? ` · Restored from Revision ${revision.restoredFromNumber}` : ""}
                      </p>
                      {revision.feedback && (
                        <p className="mt-2 rounded-[8px] border border-[#863846]/25 bg-[#F7ECEE]/55 px-3 py-2 text-xs text-[#863846]">
                          Feedback from {revision.feedback.actorName}: {revision.feedback.reason}
                        </p>
                      )}
                      {revision.restoration && (
                        <p className="mt-2 rounded-[8px] border border-[#1E3A5F]/20 bg-[#EEF2F6] px-3 py-2 text-xs text-[#162032]">
                          <strong className="font-semibold text-[#1E3A5F]">Reverted by {revision.restoration.actorName}:</strong>{" "}
                          {revision.restoration.reason}
                        </p>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <a
                        href={previewPath(revision)}
                        className="rounded-[10px] border border-[#CBD2DC] bg-white px-3 py-1.5 text-xs font-semibold text-[#162032] transition hover:bg-[#F1F3F6]"
                      >
                        Preview
                      </a>
                      {!revision.isLive && initialData.live && (
                        <button
                          type="button"
                          onClick={() => openCompare(revision)}
                          className="rounded-[10px] border border-[#CBD2DC] bg-white px-3 py-1.5 text-xs font-semibold text-[#162032] transition hover:bg-[#F1F3F6]"
                        >
                          Compare with live
                        </button>
                      )}
                      {canRestore && revision.canRestore && (
                        <button
                          type="button"
                          onClick={() => openRestore(revision)}
                          className="rounded-[10px] bg-[#1E3A5F] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#152B47]"
                        >
                          Restore as draft
                        </button>
                      )}
                      {canRevert && revision.revertTarget && (
                        <button
                          type="button"
                          onClick={() => openRevert({
                            kind: "homepage",
                            fromRevision: revision,
                            targetId: revision.revertTarget!.id,
                            targetNumber: revision.revertTarget!.number,
                          })}
                          className="rounded-[10px] bg-[#1E3A5F] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#152B47]"
                        >
                          Revert to Revision {revision.revertTarget.number}
                        </button>
                      )}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="rounded-[10px] border border-[#E4E7EC] bg-[#F7F8FA] p-4 text-sm text-[#697586]">
            No homepage revisions found.
          </p>
        )}
      </section>

      <section
        aria-label="Announcement revisions"
        className="rounded-2xl border border-[#E4E7EC] bg-white p-5 shadow-[0_2px_12px_rgba(15,34,61,0.04)] sm:p-6"
      >
        <div className="mb-4 flex flex-wrap items-center justify-between gap-4">
          <h2 className="font-display text-lg font-semibold text-[#162032]">Announcement revisions</h2>
          <Link
            href="/staff/announcements"
            className="rounded-[10px] border border-[#CBD2DC] bg-white px-3.5 py-2 text-xs font-semibold text-[#162032] transition hover:bg-[#F7F8FA]"
          >
            Open Announcements
          </Link>
        </div>

        {announcementHistory.revisions.length ? (
          <ul className="space-y-2.5">
            {announcementHistory.revisions.map(revision => {
              const statusText = announcementStatusLabel(revision.status, revision.isLive);
              return (
                <li
                  key={revision.revisionId}
                  className="rounded-[12px] border border-[#E4E7EC] bg-[#F7F8FA] p-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="min-w-0 flex-1 basis-60">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-sm font-semibold text-[#162032]">
                          {revision.title} · Revision {revision.number}
                        </h3>
                        <StatusPill
                          label={revision.isLive ? "Live" : statusText}
                          tone={toneForStatus(revision.status, revision.isLive)}
                        />
                      </div>
                      <p className="mt-1.5 whitespace-pre-wrap wrap-anywhere text-sm text-[#4B5565]">
                        {revision.summary}
                      </p>
                      <p className="mt-1 text-xs text-[#697586]">
                        Version {revision.version} · Updated {formatTime(revision.updatedAt)}
                      </p>
                      {revision.feedback && (
                        <p className="mt-2 rounded-[8px] border border-[#863846]/25 bg-[#F7ECEE]/55 px-3 py-2 text-xs text-[#863846]">
                          Feedback from {revision.feedback.actorName}: {revision.feedback.reason}
                        </p>
                      )}
                      {revision.withdrawal && (
                        <p className="mt-2 rounded-[8px] border border-[#863846]/25 bg-[#F7ECEE]/55 px-3 py-2 text-xs text-[#863846]">
                          Withdrawn by {revision.withdrawal.actorName}: {revision.withdrawal.reason}
                        </p>
                      )}
                      {revision.revertNote && (
                        <p className="mt-2 rounded-[8px] border border-[#1E3A5F]/20 bg-[#EEF2F6] px-3 py-2 text-xs text-[#162032]">
                          <strong className="font-semibold text-[#1E3A5F]">Sent back by {revision.revertNote.actorName}:</strong>{" "}
                          {revision.revertNote.reason}
                        </p>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Link
                        href="/staff/announcements"
                        className="rounded-[10px] border border-[#CBD2DC] bg-white px-3 py-1.5 text-xs font-semibold text-[#162032] transition hover:bg-[#F1F3F6]"
                      >
                        View in Announcements
                      </Link>
                      {canRevert && revision.revertTarget && (
                        <button
                          type="button"
                          onClick={() => openRevert({
                            kind: "announcement",
                            fromRevision: revision,
                            targetId: revision.revertTarget!.id,
                            targetNumber: revision.revertTarget!.number,
                          })}
                          className="rounded-[10px] bg-[#1E3A5F] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#152B47]"
                        >
                          Revert to Revision {revision.revertTarget.number}
                        </button>
                      )}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="rounded-[10px] border border-[#E4E7EC] bg-[#F7F8FA] p-4 text-sm text-[#697586]">
            No announcement revisions yet.
          </p>
        )}
      </section>

      <section
        aria-label="Editorial activity"
        className="rounded-2xl border border-[#E4E7EC] bg-white p-5 shadow-[0_2px_12px_rgba(15,34,61,0.04)] sm:p-6"
      >
        <h2 className="mb-4 font-display text-lg font-semibold text-[#162032]">Activity timeline</h2>
        {timeline.length ? (
          <ol className="space-y-2.5">
            {timeline.map(event => (
              <li
                key={event.id}
                className="rounded-[12px] border border-[#E4E7EC] bg-[#F7F8FA] p-4 text-sm"
              >
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="font-semibold text-[#162032]">{event.heading}</p>
                  <time dateTime={event.createdAt} className="text-xs text-[#697586]">
                    {formatTime(event.createdAt)}
                  </time>
                </div>
                <p className="mt-1 text-xs text-[#697586]">
                  {event.actorName} · Version {event.version}
                </p>
                {event.note && (
                  <p className="mt-2 whitespace-pre-wrap wrap-anywhere text-sm text-[#4B5565]">
                    {event.note}
                  </p>
                )}
              </li>
            ))}
          </ol>
        ) : (
          <p className="rounded-[10px] border border-[#E4E7EC] bg-[#F7F8FA] p-4 text-sm text-[#697586]">
            Activity will appear here as homepage revisions and announcements are drafted, submitted, reviewed, published, withdrawn or restored.
          </p>
        )}
      </section>

      <dialog
        ref={compareDialog}
        aria-labelledby="compare-dialog-title"
        onClose={() => setCompareTarget(null)}
        onClick={event => { if (event.target === event.currentTarget) closeCompare(); }}
        className="m-auto max-h-[90dvh] w-[calc(100%_-_2rem)] max-w-3xl overflow-y-auto rounded-[20px] border border-[#E4E7EC] bg-white p-6 shadow-[0_20px_48px_-8px_rgba(15,34,61,0.22)] backdrop:bg-[#162032]/45 backdrop:backdrop-blur-xs sm:p-8"
      >
        {compareTarget && initialData.live && (
          <div>
            <div className="flex items-start justify-between gap-4 border-b border-[#E4E7EC] pb-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-[#697586]">Revision comparison</p>
                <h2 id="compare-dialog-title" className="mt-1 font-display text-2xl font-bold text-[#162032]">
                  Revision {compareTarget.number} vs Live Revision {initialData.live.number}
                </h2>
              </div>
              <button
                type="button"
                onClick={closeCompare}
                className="rounded-[10px] border border-[#CBD2DC] bg-white px-3.5 py-2 text-sm font-semibold text-[#162032] transition hover:bg-[#F7F8FA]"
              >
                Close
              </button>
            </div>
            <div className="mt-5">
              <RevisionComparison
                diffs={diffHomepageContent(compareTarget.content, initialData.live.content)}
                liveLabel={`Live · Revision ${initialData.live.number}`}
                proposedLabel={`Revision ${compareTarget.number} · ${revisionStatusLabel(compareTarget.status, compareTarget.isLive)}`}
                liveWelcomePhotoAssetId={initialData.live.welcomePhotoAssetId}
                proposedWelcomePhotoAssetId={compareTarget.welcomePhotoAssetId}
                liveWelcomeAlt={initialData.live.content.welcomePhotoAlt}
                proposedWelcomeAlt={compareTarget.content.welcomePhotoAlt}
                livePhotoAssetId={initialData.live.photoAssetId}
                proposedPhotoAssetId={compareTarget.photoAssetId}
                liveAlt={initialData.live.content.campusPhotoAlt}
                proposedAlt={compareTarget.content.campusPhotoAlt}
              />
            </div>
          </div>
        )}
      </dialog>

      <dialog
        ref={restoreDialog}
        aria-labelledby="restore-dialog-title"
        onClose={() => setRestoreTarget(null)}
        onCancel={event => { if (pending) event.preventDefault(); }}
        onClick={event => { if (!pending && event.target === event.currentTarget) closeRestore(); }}
        className="m-auto max-h-[90dvh] w-[calc(100%_-_2rem)] max-w-xl overflow-y-auto rounded-[20px] border border-[#E4E7EC] bg-white p-6 shadow-[0_20px_48px_-8px_rgba(15,34,61,0.22)] backdrop:bg-[#162032]/45 backdrop:backdrop-blur-xs sm:p-8"
      >
        {restoreTarget && (
          <div>
            <StatusPill label="Restore snapshot" tone="draft" />
            <p className="mt-3 text-xs font-semibold uppercase tracking-wide text-[#697586]">
              Homepage / Restore Revision {restoreTarget.number}
            </p>
            <h2 id="restore-dialog-title" className="mt-1.5 font-display text-2xl font-bold text-[#162032]">
              Restore Revision {restoreTarget.number} as a new draft?
            </h2>
            <p className="mt-2.5 text-sm leading-relaxed text-[#4B5565]">
              This copies Revision {restoreTarget.number} into a new draft with its own revision ID.
              {initialData.live ? ` Live Revision ${initialData.live.number} stays live.` : ""} The restored draft must go through review before publication.
            </p>
            {initialData.hasWorkInProgress && initialData.latest && (
              <p role="alert" className="mt-4 rounded-[10px] border border-[#863846]/35 bg-[#F7ECEE]/60 p-3.5 text-sm font-medium text-[#863846]">
                Warning: Revision {initialData.latest.number} ({revisionStatusLabel(initialData.latest.status, false)}) is currently in progress and will be marked Replaced. Save or note any unsaved edits first.
              </p>
            )}
            {errorMessage && <p role="alert" className="mt-4 text-sm font-medium text-[#863846]">{errorMessage}</p>}
            <div className="mt-6 flex flex-wrap gap-3">
              <button
                type="button"
                disabled={pending}
                onClick={closeRestore}
                className="flex-1 rounded-[10px] border border-[#CBD2DC] bg-white px-4 py-2.5 text-sm font-semibold text-[#162032] transition hover:bg-[#F7F8FA] disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={pending}
                onClick={confirmRestore}
                className="flex-1 rounded-[10px] bg-[#1E3A5F] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#152B47] disabled:opacity-50"
              >
                {pending ? "Restoring…" : `Confirm restore revision ${restoreTarget.number}`}
              </button>
            </div>
          </div>
        )}
      </dialog>

      <dialog
        ref={revertDialog}
        aria-labelledby="revert-dialog-title"
        onClose={() => setRevertTarget(null)}
        onCancel={event => { if (pending) event.preventDefault(); }}
        onClick={event => { if (!pending && event.target === event.currentTarget) closeRevert(); }}
        className="m-auto max-h-[90dvh] w-[calc(100%_-_2rem)] max-w-xl overflow-y-auto rounded-[20px] border border-[#E4E7EC] bg-white p-6 shadow-[0_20px_48px_-8px_rgba(15,34,61,0.22)] backdrop:bg-[#162032]/45 backdrop:backdrop-blur-xs sm:p-8"
      >
        {revertTarget && (
          <form onSubmit={confirmRevert} noValidate>
            <StatusPill label="Revert live version" tone="changes" />
            <p className="mt-3 text-xs font-semibold uppercase tracking-wide text-[#697586]">
              {revertTarget.kind === "homepage"
                ? `Homepage / Revision ${revertTarget.fromRevision.number} → Revision ${revertTarget.targetNumber}`
                : `Announcement / ${revertTarget.fromRevision.title} · Revision ${revertTarget.fromRevision.number} → Revision ${revertTarget.targetNumber}`}
            </p>
            <h2 id="revert-dialog-title" className="mt-1.5 font-display text-2xl font-bold text-[#162032]">
              Revert Revision {revertTarget.fromRevision.number} to Revision {revertTarget.targetNumber}?
            </h2>
            <p className="mt-2.5 text-sm leading-relaxed text-[#4B5565]">
              {revertTarget.kind === "homepage"
                ? `The live homepage will immediately revert to Revision ${revertTarget.targetNumber}, and a new editable draft will be sent to the editor with your note explaining what needs to change from Revision ${revertTarget.fromRevision.number}.`
                : `The live announcement will immediately revert to Revision ${revertTarget.targetNumber}, and a new editable draft will be sent to the editor with your note explaining what needs to change from Revision ${revertTarget.fromRevision.number}.`}
            </p>
            {revertTarget.kind === "homepage" && initialData.hasWorkInProgress && initialData.latest && (
              <p role="alert" className="mt-4 rounded-[10px] border border-[#863846]/35 bg-[#F7ECEE]/60 p-3.5 text-sm font-medium text-[#863846]">
                Note: Current Revision {initialData.latest.number} ({revisionStatusLabel(initialData.latest.status, false)}) will be marked Replaced so the editor starts cleanly from Revision {revertTarget.targetNumber}.
              </p>
            )}

            <div className="mt-5 flex items-baseline justify-between gap-2">
              <label htmlFor="revert-reason" className="block text-sm font-semibold text-[#162032]">
                Why does Revision {revertTarget.fromRevision.number} need to revert to Revision {revertTarget.targetNumber}, and what should the editor change? (required)
              </label>
              <p id="revert-reason-count" className="text-xs text-[#697586]">
                {Array.from(revertReason.trim()).length} / {reviewReasonLimit} characters
              </p>
            </div>
            <textarea
              ref={revertReasonInput}
              id="revert-reason"
              name="reason"
              rows={4}
              value={revertReason}
              disabled={pending}
              placeholder={`Explain what was wrong with Revision ${revertTarget.fromRevision.number} and what the editor should fix before resubmitting…`}
              aria-invalid={Boolean(revertReasonError)}
              aria-describedby={revertReasonError ? "revert-reason-count revert-reason-error" : "revert-reason-count"}
              onChange={event => { setRevertReason(event.target.value); setRevertReasonError(""); }}
              className={`mt-1.5 w-full rounded-[10px] border bg-white p-3 text-sm text-[#162032] outline-none transition focus:ring-2 disabled:bg-[#F7F8FA] ${
                revertReasonError
                  ? "border-[#863846] focus:border-[#863846] focus:ring-[#863846]/15"
                  : "border-[#CBD2DC] focus:border-[#1E3A5F] focus:ring-[#1E3A5F]/15"
              }`}
            />
            {revertReasonError && (
              <p id="revert-reason-error" role="alert" className="mt-2 text-sm font-medium text-[#863846]">
                {revertReasonError}
              </p>
            )}
            {errorMessage && (
              <p role="alert" className="mt-3 text-sm font-medium text-[#863846]">
                {errorMessage}
              </p>
            )}

            <div className="mt-6 flex flex-wrap gap-3">
              <button
                type="button"
                disabled={pending}
                onClick={closeRevert}
                className="flex-1 rounded-[10px] border border-[#CBD2DC] bg-white px-4 py-2.5 text-sm font-semibold text-[#162032] transition hover:bg-[#F7F8FA] disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={pending}
                className="flex-1 rounded-[10px] bg-[#1E3A5F] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#152B47] disabled:opacity-50"
              >
                {pending ? "Reverting…" : "Revert & send to editor"}
              </button>
            </div>
          </form>
        )}
      </dialog>
    </div>
  );
}
