"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  ANNOUNCEMENT_SUMMARY_LIMIT,
  ANNOUNCEMENT_TITLE_LIMIT,
  announcementStatusLabel,
  validateAnnouncementContent,
} from "@/features/announcements/rules";
import { reviewReasonLimit, validateReviewReason } from "@/features/homepage/revision";
import type { StaffAnnouncementItem } from "@/server/announcements/service";

function formatTime(value: string) {
  return new Date(value).toLocaleString("en-SG", {
    timeZone: "Asia/Singapore",
    dateStyle: "medium",
    timeStyle: "short",
  }) + " SGT";
}

function newOperationId() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return "00000000-0000-4000-8000-000000000000";
}

type EditorDraftState = {
  mode: "create" | "edit";
  announcementId?: string;
  revisionId?: string;
  version?: number;
  title: string;
  summary: string;
};

type DialogAction =
  | { kind: "submit"; item: StaffAnnouncementItem }
  | { kind: "approve"; item: StaffAnnouncementItem }
  | { kind: "requestChanges"; item: StaffAnnouncementItem }
  | { kind: "publish"; item: StaffAnnouncementItem; operationId: string }
  | { kind: "withdraw"; item: StaffAnnouncementItem };

export function AnnouncementsScreen({
  items,
  canEdit,
  canReview,
}: {
  items: StaffAnnouncementItem[];
  canEdit: boolean;
  canReview: boolean;
}) {
  const router = useRouter();
  const [filter, setFilter] = useState<"all" | "homepage" | "withdrawn">("all");
  const [editorState, setEditorState] = useState<EditorDraftState | null>(null);
  const [editorError, setEditorError] = useState("");
  const [dialogAction, setDialogAction] = useState<DialogAction | null>(null);
  const [reason, setReason] = useState("");
  const [reasonError, setReasonError] = useState("");
  const [dialogError, setDialogError] = useState("");
  const [pending, setPending] = useState(false);
  const [statusMessage, setStatusMessage] = useState("");
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    if (!dialogAction) return;
    const previous = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    return () => { document.documentElement.style.overflow = previous; };
  }, [dialogAction]);

  const filtered = items.filter(item => {
    if (filter === "homepage") return item.isOnHomepage;
    if (filter === "withdrawn") return item.withdrawnAt !== null || item.latest.status === "WITHDRAWN";
    return item.withdrawnAt === null || item.latest.status !== "WITHDRAWN";
  });

  function openAction(action: DialogAction) {
    setDialogError("");
    setReason("");
    setReasonError("");
    setDialogAction(action);
    dialogRef.current?.showModal();
  }

  function closeAction() {
    if (pending) return;
    dialogRef.current?.close();
    setDialogAction(null);
  }

  async function saveNotice(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editorState || pending) return;
    const checked = validateAnnouncementContent(editorState.title, editorState.summary);
    if (!checked.valid) {
      setEditorError(checked.message);
      return;
    }
    setPending(true);
    setEditorError("");
    setStatusMessage("");
    try {
      const endpoint = editorState.mode === "create" ? "/api/staff/announcements" : "/api/staff/announcements/draft";
      const payload = editorState.mode === "create"
        ? { title: editorState.title, summary: editorState.summary }
        : {
            announcementId: editorState.announcementId,
            revisionId: editorState.revisionId,
            version: editorState.version,
            title: editorState.title,
            summary: editorState.summary,
          };
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const result: { message?: string } = await response.json();
      if (!response.ok) {
        setEditorError(result.message || "Could not save the announcement draft.");
        return;
      }
      setEditorState(null);
      setStatusMessage("Announcement draft saved. The public homepage is unchanged.");
      router.refresh();
    } catch {
      setEditorError("Could not save the announcement draft. Please try again.");
    } finally {
      setPending(false);
    }
  }

  async function startNewDraft(item: StaffAnnouncementItem, replacePending = false) {
    if (pending) return;
    if (replacePending && !window.confirm("Replace the pending notice review or approval and open a new draft?")) {
      return;
    }
    setPending(true);
    setStatusMessage("");
    try {
      const response = await fetch("/api/staff/announcements/start-draft", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ announcementId: item.id, confirmed: true, replacePending }),
      });
      const result: { announcementId?: string; revisionId?: string; version?: number; message?: string } = await response.json();
      if (!response.ok || !result.revisionId || !result.version) {
        setStatusMessage(result.message || "Could not start a new draft.");
        return;
      }
      setEditorState({
        mode: "edit",
        announcementId: item.id,
        revisionId: result.revisionId,
        version: result.version,
        title: item.latest.title,
        summary: item.latest.summary,
      });
      setEditorError("");
      router.refresh();
    } catch {
      setStatusMessage("Could not start a new draft. Please try again.");
    } finally {
      setPending(false);
    }
  }

  async function confirmDialogAction(event?: FormEvent) {
    event?.preventDefault();
    if (!dialogAction || pending) return;
    if (dialogAction.kind === "requestChanges" || dialogAction.kind === "withdraw") {
      const checked = validateReviewReason(reason);
      if (!checked.valid) {
        setReasonError(checked.message);
        return;
      }
    }
    setPending(true);
    setDialogError("");
    setReasonError("");

    try {
      let endpoint = "";
      let body: Record<string, unknown> = {};
      const item = dialogAction.item;

      if (dialogAction.kind === "submit") {
        endpoint = "/api/staff/announcements/submit";
        body = { announcementId: item.id, revisionId: item.latest.id, version: item.latest.version, confirmed: true };
      } else if (dialogAction.kind === "approve") {
        endpoint = "/api/staff/announcements/review";
        body = {
          announcementId: item.id,
          revisionId: item.latest.id,
          version: item.latest.version,
          expectedLiveRevisionId: item.liveRevisionId,
          decision: "approve",
          confirmed: true,
        };
      } else if (dialogAction.kind === "requestChanges") {
        endpoint = "/api/staff/announcements/review";
        body = {
          announcementId: item.id,
          revisionId: item.latest.id,
          version: item.latest.version,
          expectedLiveRevisionId: item.liveRevisionId,
          decision: "requestChanges",
          reason,
          confirmed: true,
        };
      } else if (dialogAction.kind === "publish") {
        endpoint = "/api/staff/announcements/publish";
        body = {
          announcementId: item.id,
          revisionId: item.latest.id,
          version: item.latest.version,
          expectedLiveRevisionId: item.liveRevisionId,
          operationId: dialogAction.operationId,
          confirmed: true,
        };
      } else if (dialogAction.kind === "withdraw") {
        endpoint = "/api/staff/announcements/withdraw";
        body = {
          announcementId: item.id,
          expectedLiveRevisionId: item.liveRevisionId,
          reason,
          confirmed: true,
        };
      }

      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const result: { message?: string; field?: string } = await response.json();
      if (!response.ok) {
        if (response.status === 400 && result.field === "reason") {
          setReasonError(result.message || "Enter a reason before continuing.");
        } else {
          setDialogError(result.message || "Could not complete this announcement action.");
        }
        return;
      }

      const messages: Record<DialogAction["kind"], string> = {
        submit: "Notice submitted for review. Public notices are unchanged.",
        approve: "Notice approved and queued for release. Public notices are unchanged.",
        requestChanges: "Changes requested for the notice. Public notices are unchanged.",
        publish: "Notice published to the live homepage.",
        withdraw: "Notice withdrawn immediately. Any pending releases for this notice were cancelled.",
      };
      setStatusMessage(messages[dialogAction.kind]);
      dialogRef.current?.close();
      setDialogAction(null);
      router.refresh();
    } catch {
      setDialogError("Could not complete this action. Please retry.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="mt-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div role="group" aria-label="Filter announcements" className="flex flex-wrap gap-2">
          {([
            ["all", "All"],
            ["homepage", "Homepage"],
            ["withdrawn", "Withdrawn"],
          ] as const).map(([key, label]) => (
            <button
              key={key}
              type="button"
              aria-pressed={filter === key}
              onClick={() => setFilter(key)}
              className="border border-neutral-400 px-4 py-2 text-sm font-semibold aria-pressed:bg-neutral-900 aria-pressed:text-white"
            >
              {label}
            </button>
          ))}
        </div>

        {canEdit && (
          <button
            type="button"
            onClick={() => {
              setEditorError("");
              setEditorState({ mode: "create", title: "", summary: "" });
            }}
            className="bg-neutral-900 px-4 py-2.5 text-sm font-semibold text-white"
          >
            New notice
          </button>
        )}
      </div>

      <p className="text-sm text-neutral-600">
        {filter === "homepage"
          ? "The newest three published notices by release time (ties broken by ID) appear on the homepage."
          : filter === "withdrawn"
            ? "Withdrawn notices are removed from all public views while preserving their withdrawal reason."
            : "Draft → In review → Approved → Published. Approval keeps public notices unchanged until Publish now."}
      </p>

      {statusMessage && (
        <p role="status" className="border border-neutral-500 bg-neutral-100 p-4 text-sm font-medium">
          {statusMessage}
        </p>
      )}

      {editorState && canEdit && (
        <form onSubmit={saveNotice} noValidate className="border border-neutral-500 bg-neutral-50 p-5 space-y-4">
          <div className="flex items-center justify-between gap-4">
            <h2 className="text-lg font-semibold">
              {editorState.mode === "create" ? "New announcement draft" : "Edit announcement draft"}
            </h2>
            <button type="button" disabled={pending} onClick={() => setEditorState(null)} className="border border-neutral-400 bg-white px-3 py-1.5 text-sm font-medium">
              Cancel
            </button>
          </div>
          <div>
            <label htmlFor="notice-title" className="block text-sm font-semibold">Title</label>
            <input
              id="notice-title"
              name="title"
              type="text"
              value={editorState.title}
              disabled={pending}
              onChange={event => { setEditorState(prev => prev ? { ...prev, title: event.target.value } : null); setEditorError(""); }}
              className="mt-2 w-full border border-neutral-400 bg-white px-3 py-2.5 text-base"
            />
            <p className="mt-1 text-xs text-neutral-600">
              {Array.from(editorState.title.trim()).length} / {ANNOUNCEMENT_TITLE_LIMIT} characters
            </p>
          </div>
          <div>
            <label htmlFor="notice-summary" className="block text-sm font-semibold">Summary</label>
            <textarea
              id="notice-summary"
              name="summary"
              rows={3}
              value={editorState.summary}
              disabled={pending}
              onChange={event => { setEditorState(prev => prev ? { ...prev, summary: event.target.value } : null); setEditorError(""); }}
              className="mt-2 w-full border border-neutral-400 bg-white p-3 text-base"
            />
            <p className="mt-1 text-xs text-neutral-600">
              {Array.from(editorState.summary.trim()).length} / {ANNOUNCEMENT_SUMMARY_LIMIT} characters
            </p>
          </div>
          {editorError && <p role="alert" className="text-sm font-semibold">{editorError}</p>}
          <div className="flex flex-wrap gap-3">
            <button type="submit" disabled={pending} className="bg-neutral-900 px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-50">
              {pending ? "Saving…" : "Save draft"}
            </button>
          </div>
        </form>
      )}

      {filtered.length ? (
        <ul className="space-y-4">
          {filtered.map(item => {
            const latest = item.latest;
            const statusText = announcementStatusLabel(latest.status, item.liveRevisionId === latest.id);
            const hasSeparateLive = Boolean(item.live && item.live.id !== latest.id);
            return (
              <li key={item.id} className="border border-neutral-300 p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h3 className="text-lg font-semibold">{latest.title}</h3>
                    <p className="mt-1 text-xs text-neutral-600">
                      Revision {latest.number} · Version {latest.version} · Updated {formatTime(latest.updatedAt)}
                      {item.isOnHomepage ? " · Shown on homepage" : ""}
                    </p>
                  </div>
                  <span className={`px-2.5 py-1 text-xs font-semibold ${item.liveRevisionId === latest.id ? "bg-neutral-900 text-white" : "bg-neutral-200 text-neutral-900"}`}>
                    {statusText}
                  </span>
                </div>

                <p className="mt-3 whitespace-pre-wrap wrap-anywhere text-sm text-neutral-800">{latest.summary}</p>

                {hasSeparateLive && item.live && (
                  <p className="mt-3 border-l-2 border-neutral-400 bg-neutral-100 p-2.5 text-xs text-neutral-700">
                    Currently live: {item.live.title} — {item.live.summary}
                  </p>
                )}

                {latest.feedback && (
                  <p className="mt-3 border-l-2 border-neutral-600 bg-neutral-100 p-2.5 text-sm">
                    <strong>Reviewer feedback ({latest.feedback.actorName}):</strong> {latest.feedback.reason}
                  </p>
                )}

                {item.lastWithdrawal && (
                  <p className="mt-3 border-l-2 border-neutral-600 bg-neutral-100 p-2.5 text-sm">
                    <strong>Withdrawn by {item.lastWithdrawal.actorName}:</strong> {item.lastWithdrawal.reason} ({formatTime(item.lastWithdrawal.createdAt)})
                  </p>
                )}

                <div className="mt-4 flex flex-wrap gap-2">
                  {canEdit && latest.status === "DRAFT" && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setEditorError("");
                          setEditorState({
                            mode: "edit",
                            announcementId: item.id,
                            revisionId: latest.id,
                            version: latest.version,
                            title: latest.title,
                            summary: latest.summary,
                          });
                        }}
                        className="border border-neutral-400 px-3 py-2 text-sm font-medium"
                      >
                        Edit draft
                      </button>
                      <button
                        type="button"
                        onClick={() => openAction({ kind: "submit", item })}
                        className="bg-neutral-900 px-4 py-2 text-sm font-semibold text-white"
                      >
                        Submit for review
                      </button>
                    </>
                  )}
                  {canEdit && ["PUBLISHED", "CHANGES_REQUESTED", "WITHDRAWN", "REPLACED"].includes(latest.status) && (
                    <button
                      type="button"
                      disabled={pending}
                      onClick={() => startNewDraft(item, false)}
                      className="border border-neutral-400 px-3 py-2 text-sm font-medium"
                    >
                      Edit as draft
                    </button>
                  )}
                  {canEdit && ["IN_REVIEW", "APPROVED"].includes(latest.status) && (
                    <button
                      type="button"
                      disabled={pending}
                      onClick={() => startNewDraft(item, true)}
                      className="border border-neutral-400 px-3 py-2 text-sm font-medium"
                    >
                      Replace with new draft
                    </button>
                  )}

                  {canReview && latest.status === "IN_REVIEW" && (
                    <>
                      <button
                        type="button"
                        onClick={() => openAction({ kind: "requestChanges", item })}
                        className="border border-neutral-500 px-3 py-2 text-sm font-semibold"
                      >
                        Request changes
                      </button>
                      <button
                        type="button"
                        onClick={() => openAction({ kind: "approve", item })}
                        className="bg-neutral-900 px-4 py-2 text-sm font-semibold text-white"
                      >
                        Approve
                      </button>
                    </>
                  )}
                  {canReview && latest.status === "APPROVED" && (
                    <button
                      type="button"
                      onClick={() => openAction({ kind: "publish", item, operationId: newOperationId() })}
                      className="bg-neutral-900 px-4 py-2 text-sm font-semibold text-white"
                    >
                      Publish now
                    </button>
                  )}
                  {canReview && item.liveRevisionId && (
                    <button
                      type="button"
                      onClick={() => openAction({ kind: "withdraw", item })}
                      className="border border-neutral-700 px-3 py-2 text-sm font-semibold"
                    >
                      Withdraw
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="border border-neutral-300 p-5 text-sm text-neutral-600">
          No matching notices. When no notices are live, the public homepage hides the Announcements section.
        </p>
      )}

      <dialog
        ref={dialogRef}
        aria-labelledby="notice-dialog-title"
        onClose={() => setDialogAction(null)}
        onCancel={event => { if (pending) event.preventDefault(); }}
        onClick={event => { if (!pending && event.target === event.currentTarget) closeAction(); }}
        className="m-auto max-h-[90dvh] w-[calc(100%_-_2rem)] max-w-xl overflow-y-auto border border-neutral-400 bg-white p-6 backdrop:bg-black/40 sm:p-8"
      >
        {dialogAction && (
          <form onSubmit={confirmDialogAction} noValidate className="space-y-4">
            <h2 id="notice-dialog-title" className="text-2xl font-semibold">
              {dialogAction.kind === "submit"
                ? "Submit notice for review?"
                : dialogAction.kind === "approve"
                  ? "Approve notice?"
                  : dialogAction.kind === "requestChanges"
                    ? "Request changes for notice"
                    : dialogAction.kind === "publish"
                      ? "Publish notice now?"
                      : "Withdraw this notice immediately?"}
            </h2>

            <p className="text-sm font-semibold">{dialogAction.item.latest.title}</p>
            <p className="text-sm text-neutral-700">
              {dialogAction.kind === "submit"
                ? "Submission locks this draft for reviewer inspection. Public notices stay unchanged."
                : dialogAction.kind === "approve"
                  ? "Approval queues this notice for release. Public notices stay unchanged until Publish now."
                  : dialogAction.kind === "requestChanges"
                    ? "Explain what the editor should change before resubmitting."
                    : dialogAction.kind === "publish"
                      ? "This notice will become live on the public homepage immediately."
                      : "This notice will disappear from all public views immediately without waiting for approval. Pending releases for this notice will be cancelled, and history will be preserved."}
            </p>

            {(dialogAction.kind === "requestChanges" || dialogAction.kind === "withdraw") && (
              <div>
                <label htmlFor="notice-reason" className="block text-sm font-semibold">Reason (required)</label>
                <textarea
                  id="notice-reason"
                  name="reason"
                  rows={3}
                  value={reason}
                  disabled={pending}
                  onChange={event => { setReason(event.target.value); setReasonError(""); }}
                  className="mt-2 w-full border border-neutral-400 p-3 text-sm"
                />
                <p className="mt-1 text-xs text-neutral-600">
                  {Array.from(reason.trim()).length} / {reviewReasonLimit} characters
                </p>
                {reasonError && <p role="alert" className="mt-2 text-sm font-semibold">{reasonError}</p>}
              </div>
            )}

            {dialogError && <p role="alert" className="text-sm font-semibold">{dialogError}</p>}

            <div className="flex flex-wrap gap-3 pt-2">
              <button type="button" disabled={pending} onClick={closeAction} className="flex-1 border border-neutral-500 px-4 py-3 text-sm font-semibold disabled:opacity-50">
                Cancel
              </button>
              <button type="submit" disabled={pending} className="flex-1 bg-neutral-900 px-4 py-3 text-sm font-semibold text-white disabled:opacity-50">
                {pending
                  ? "Working…"
                  : dialogAction.kind === "submit"
                    ? "Confirm submit"
                    : dialogAction.kind === "approve"
                      ? "Confirm approve"
                      : dialogAction.kind === "requestChanges"
                        ? "Send change request"
                        : dialogAction.kind === "publish"
                          ? "Confirm publish"
                          : "Withdraw now"}
              </button>
            </div>
          </form>
        )}
      </dialog>
    </div>
  );
}
