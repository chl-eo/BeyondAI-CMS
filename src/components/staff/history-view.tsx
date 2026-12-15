"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { diffHomepageContent } from "@/features/homepage/content";
import { eventKindLabel, previewPath, revisionStatusLabel } from "@/features/homepage/revision";
import type { HistoryRevisionItem, HomepageHistoryData, RestoreResult } from "@/server/homepage/history";
import { RevisionComparison } from "./revision-comparison";

function formatTime(value: string) {
  return new Date(value).toLocaleString("en-SG", {
    timeZone: "Asia/Singapore",
    dateStyle: "medium",
    timeStyle: "short",
  }) + " SGT";
}

export function HistoryView({ initialData, canRestore }: { initialData: HomepageHistoryData; canRestore: boolean }) {
  const router = useRouter();
  const [compareTarget, setCompareTarget] = useState<HistoryRevisionItem | null>(null);
  const [restoreTarget, setRestoreTarget] = useState<HistoryRevisionItem | null>(null);
  const [pending, setPending] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [statusMessage, setStatusMessage] = useState("");
  const restoreDialog = useRef<HTMLDialogElement>(null);
  const compareDialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    if (!restoreTarget && !compareTarget) return;
    const previous = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    return () => { document.documentElement.style.overflow = previous; };
  }, [restoreTarget, compareTarget]);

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
    <div className="mt-8 space-y-10">
      {statusMessage && (
        <div role="status" className="border border-neutral-500 bg-neutral-100 p-4 text-sm font-medium">
          <p>{statusMessage}</p>
          <Link href="/staff/homepage" className="mt-2 inline-block underline">Open homepage editor</Link>
        </div>
      )}

      <section aria-label="Homepage revisions">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-4">
          <h2 className="text-xl font-semibold">Homepage revisions</h2>
          <Link href="/" className="border border-neutral-400 px-4 py-2 text-sm font-semibold">View live homepage</Link>
        </div>

        {initialData.revisions.length ? (
          <ul className="space-y-3">
            {initialData.revisions.map(revision => {
              const statusText = revisionStatusLabel(revision.status, revision.isLive);
              return (
                <li key={revision.id} className="border border-neutral-300 p-4 sm:p-5">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="min-w-0 flex-1 basis-60">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-semibold">Revision {revision.number}</h3>
                        <span className={`px-2.5 py-1 text-xs font-semibold ${revision.isLive ? "bg-neutral-900 text-white" : "bg-neutral-200 text-neutral-900"}`}>
                          {statusText}
                        </span>
                      </div>
                      <p className="mt-2 wrap-anywhere text-sm">{revision.headline}</p>
                      <p className="mt-1 text-xs text-neutral-600">
                        Version {revision.version} · Saved {formatTime(revision.savedAt)}
                        {revision.restoredFromNumber ? ` · Restored from Revision ${revision.restoredFromNumber}` : ""}
                      </p>
                      {revision.feedback && (
                        <p className="mt-2 border-l-2 border-neutral-500 pl-3 text-sm text-neutral-700">
                          Feedback from {revision.feedback.actorName}: {revision.feedback.reason}
                        </p>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <a href={previewPath(revision)} className="border border-neutral-400 px-3 py-2 text-sm font-medium">
                        Preview
                      </a>
                      {!revision.isLive && initialData.live && (
                        <button
                          type="button"
                          onClick={() => openCompare(revision)}
                          className="border border-neutral-400 px-3 py-2 text-sm font-medium"
                        >
                          Compare with live
                        </button>
                      )}
                      {canRestore && revision.canRestore && (
                        <button
                          type="button"
                          onClick={() => openRestore(revision)}
                          className="bg-neutral-900 px-3 py-2 text-sm font-semibold text-white"
                        >
                          Restore as draft
                        </button>
                      )}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="border border-neutral-300 p-4 text-sm text-neutral-600">No homepage revisions found.</p>
        )}
      </section>

      <section aria-label="Editorial activity">
        <h2 className="mb-4 text-xl font-semibold">Activity timeline</h2>
        {initialData.events.length ? (
          <ol className="space-y-3">
            {initialData.events.map(event => (
              <li key={event.id} className="border border-neutral-300 p-4 text-sm">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="font-semibold">
                    Revision {event.revisionNumber} · {eventKindLabel(event.kind)}
                  </p>
                  <time dateTime={event.createdAt} className="text-xs text-neutral-600">
                    {formatTime(event.createdAt)}
                  </time>
                </div>
                <p className="mt-1 text-neutral-700">
                  {event.actorName} · Version {event.revisionVersion}
                </p>
                {event.note && <p className="mt-2 whitespace-pre-wrap wrap-anywhere text-neutral-700">{event.note}</p>}
              </li>
            ))}
          </ol>
        ) : (
          <p className="border border-neutral-300 p-4 text-sm text-neutral-600">
            Activity will appear here as revisions are submitted, reviewed, published or restored.
          </p>
        )}
      </section>

      <dialog
        ref={compareDialog}
        aria-labelledby="compare-dialog-title"
        onClose={() => setCompareTarget(null)}
        onClick={event => { if (event.target === event.currentTarget) closeCompare(); }}
        className="m-auto max-h-[90dvh] w-[calc(100%_-_2rem)] max-w-3xl overflow-y-auto border border-neutral-400 bg-white p-6 backdrop:bg-black/40 sm:p-8"
      >
        {compareTarget && initialData.live && (
          <div>
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-sm font-semibold text-neutral-600">Revision comparison</p>
                <h2 id="compare-dialog-title" className="mt-1 text-2xl font-semibold">
                  Revision {compareTarget.number} vs Live Revision {initialData.live.number}
                </h2>
              </div>
              <button type="button" onClick={closeCompare} className="border border-neutral-500 px-3 py-2 text-sm font-semibold">
                Close
              </button>
            </div>
            <div className="mt-5">
              <RevisionComparison
                diffs={diffHomepageContent(compareTarget.content, initialData.live.content)}
                liveLabel={`Live · Revision ${initialData.live.number}`}
                proposedLabel={`Revision ${compareTarget.number} · ${revisionStatusLabel(compareTarget.status, compareTarget.isLive)}`}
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
        className="m-auto max-h-[90dvh] w-[calc(100%_-_2rem)] max-w-xl overflow-y-auto border border-neutral-400 bg-white p-6 backdrop:bg-black/40 sm:p-8"
      >
        {restoreTarget && (
          <div>
            <p className="text-sm font-semibold text-neutral-600">Homepage / Restore Revision {restoreTarget.number}</p>
            <h2 id="restore-dialog-title" className="mt-3 text-2xl font-semibold">Restore Revision {restoreTarget.number} as a new draft?</h2>
            <p className="mt-3 text-sm text-neutral-700">
              This copies Revision {restoreTarget.number} into a new draft with its own revision ID.
              {initialData.live ? ` Live Revision ${initialData.live.number} stays live.` : ""} The restored draft must go through review before publication.
            </p>
            {initialData.hasWorkInProgress && initialData.latest && (
              <p role="alert" className="mt-4 border border-neutral-500 bg-neutral-100 p-3 text-sm font-medium">
                Warning: Revision {initialData.latest.number} ({revisionStatusLabel(initialData.latest.status, false)}) is currently in progress and will be marked Replaced. Save or note any unsaved edits first.
              </p>
            )}
            {errorMessage && <p role="alert" className="mt-4 text-sm font-semibold">{errorMessage}</p>}
            <div className="mt-6 flex flex-wrap gap-3">
              <button type="button" disabled={pending} onClick={closeRestore} className="flex-1 border border-neutral-500 px-4 py-3 text-sm font-semibold disabled:opacity-50">
                Cancel
              </button>
              <button type="button" disabled={pending} onClick={confirmRestore} className="flex-1 bg-neutral-900 px-4 py-3 text-sm font-semibold text-white disabled:opacity-50">
                {pending ? "Restoring…" : `Confirm restore revision ${restoreTarget.number}`}
              </button>
            </div>
          </div>
        )}
      </dialog>
    </div>
  );
}
