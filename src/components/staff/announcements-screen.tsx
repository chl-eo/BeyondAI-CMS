"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { AnnouncementBody } from "@/components/announcement-body";
import { hasAnnouncementFullContent } from "@/features/announcements/rich-text";
import {
  ANNOUNCEMENT_SUMMARY_LIMIT,
  ANNOUNCEMENT_TITLE_LIMIT,
  announcementStatusLabel,
  MAX_ACTIVE_ANNOUNCEMENTS,
  validateAnnouncementContent,
} from "@/features/announcements/rules";
import { reviewReasonLimit, validateReviewReason } from "@/features/homepage/revision";
import type { StaffAnnouncementItem } from "@/server/announcements/service";
import { AnnouncementRichEditor } from "./announcement-rich-editor";
import { StatusPill, toneForStatus } from "./status-pill";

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
  fullContent: string;
  revertNote?: { actorName: string; reason: string; createdAt: string } | null;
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
  const [limitPopupOpen, setLimitPopupOpen] = useState(false);
  const [limitPopupContext, setLimitPopupContext] = useState<"create" | "publish">("create");
  const dialogRef = useRef<HTMLDialogElement>(null);
  const limitDialogRef = useRef<HTMLDialogElement>(null);

  const liveCount = items.filter(item => Boolean(item.liveRevisionId && !item.withdrawnAt)).length;
  const atMaxLiveLimit = liveCount >= MAX_ACTIVE_ANNOUNCEMENTS;

  useEffect(() => {
    if (!dialogAction && !limitPopupOpen) return;
    const previous = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    return () => { document.documentElement.style.overflow = previous; };
  }, [dialogAction, limitPopupOpen]);

  function openLimitPopup(context: "create" | "publish") {
    setLimitPopupContext(context);
    setLimitPopupOpen(true);
    limitDialogRef.current?.showModal();
  }

  function closeLimitPopup() {
    limitDialogRef.current?.close();
    setLimitPopupOpen(false);
  }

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
    const checked = validateAnnouncementContent(editorState.title, editorState.summary, editorState.fullContent);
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
        ? { title: editorState.title, summary: editorState.summary, fullContent: editorState.fullContent }
        : {
            announcementId: editorState.announcementId,
            revisionId: editorState.revisionId,
            version: editorState.version,
            title: editorState.title,
            summary: editorState.summary,
            fullContent: editorState.fullContent,
          };
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const result: { message?: string; code?: string } = await response.json();
      if (!response.ok) {
        if (result.code === "MAX_ACTIVE_ANNOUNCEMENTS") {
          setEditorState(null);
          openLimitPopup("create");
          return;
        }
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
        fullContent: item.latest.fullContent,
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
      const result: { message?: string; field?: string; code?: string } = await response.json();
      if (!response.ok) {
        if (result.code === "MAX_ACTIVE_ANNOUNCEMENTS") {
          dialogRef.current?.close();
          setDialogAction(null);
          openLimitPopup("publish");
          return;
        }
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
    <div className="mt-6 space-y-6">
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
              className="rounded-full border border-[#E4E7EC] bg-white px-4 py-1.5 text-sm font-medium text-[#4B5565] transition hover:bg-[#F1F3F6] aria-pressed:border-[#1E3A5F] aria-pressed:bg-[#1E3A5F] aria-pressed:text-white"
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <StatusPill
            label={`Running live: ${liveCount} / ${MAX_ACTIVE_ANNOUNCEMENTS}`}
            tone={atMaxLiveLimit ? "review" : "live"}
          />
          {canEdit && (
            <button
              type="button"
              onClick={() => {
                if (atMaxLiveLimit) {
                  openLimitPopup("create");
                  return;
                }
                setEditorError("");
                setEditorState({ mode: "create", title: "", summary: "", fullContent: "" });
              }}
              className="rounded-[10px] bg-[#1E3A5F] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#152B47]"
            >
              New notice
            </button>
          )}
        </div>
      </div>

      <p className="text-xs text-[#697586]">
        {filter === "homepage"
          ? `Up to ${MAX_ACTIVE_ANNOUNCEMENTS} published notices appear on the homepage (newest first, ties broken by ID).`
          : filter === "withdrawn"
            ? "Withdrawn notices are removed from all public views while preserving their withdrawal reason."
            : `Draft → In review → Approved → Published. Up to ${MAX_ACTIVE_ANNOUNCEMENTS} announcements can run live at once.`}
      </p>

      {statusMessage && (
        <p role="status" className="rounded-xl border border-[#E4E7EC] bg-white p-4 text-sm font-medium text-[#162032] shadow-xs">
          {statusMessage}
        </p>
      )}

      {editorState && canEdit && (
        <form
          onSubmit={saveNotice}
          noValidate
          className="space-y-4 rounded-2xl border-[1.5px] border-[#1E3A5F] bg-white p-6 shadow-[0_10px_28px_-4px_rgba(15,34,61,0.08)]"
        >
          <div className="flex items-center justify-between gap-4 border-b border-[#E4E7EC] pb-3.5">
            <h2 className="font-display text-lg font-semibold text-[#162032]">
              {editorState.mode === "create" ? "New announcement draft" : "Edit announcement draft"}
            </h2>
            <button
              type="button"
              disabled={pending}
              onClick={() => setEditorState(null)}
              className="rounded-[10px] border border-[#CBD2DC] bg-white px-3 py-1.5 text-xs font-semibold text-[#162032] transition hover:bg-[#F7F8FA]"
            >
              Cancel
            </button>
          </div>
          {editorState.revertNote && (
            <div className="rounded-xl border border-[#863846]/30 bg-[#F7ECEE]/55 p-3.5">
              <p className="text-xs font-semibold uppercase tracking-wide text-[#863846]">
                Sent back by {editorState.revertNote.actorName}
              </p>
              <p className="mt-1 whitespace-pre-wrap wrap-anywhere text-sm font-medium text-[#162032]">
                {editorState.revertNote.reason}
              </p>
            </div>
          )}
          <div>
            <div className="flex items-baseline justify-between gap-2">
              <label htmlFor="notice-title" className="block text-sm font-semibold text-[#162032]">Title</label>
              <p className="text-xs text-[#697586]">
                {Array.from(editorState.title.trim()).length} / {ANNOUNCEMENT_TITLE_LIMIT} characters
              </p>
            </div>
            <input
              id="notice-title"
              name="title"
              type="text"
              value={editorState.title}
              disabled={pending}
              onChange={event => { setEditorState(prev => prev ? { ...prev, title: event.target.value } : null); setEditorError(""); }}
              className="mt-1.5 w-full rounded-[10px] border border-[#CBD2DC] bg-white px-3.5 py-2.5 text-base text-[#162032] outline-none transition focus:border-[#1E3A5F] focus:ring-2 focus:ring-[#1E3A5F]/15"
            />
          </div>
          <div>
            <div className="flex items-baseline justify-between gap-2">
              <label htmlFor="notice-summary" className="block text-sm font-semibold text-[#162032]">Summary</label>
              <p className="text-xs text-[#697586]">
                {Array.from(editorState.summary.trim()).length} / {ANNOUNCEMENT_SUMMARY_LIMIT} characters
              </p>
            </div>
            <textarea
              id="notice-summary"
              name="summary"
              rows={3}
              value={editorState.summary}
              disabled={pending}
              onChange={event => { setEditorState(prev => prev ? { ...prev, summary: event.target.value } : null); setEditorError(""); }}
              className="mt-1.5 w-full rounded-[10px] border border-[#CBD2DC] bg-white p-3.5 text-base text-[#162032] outline-none transition focus:border-[#1E3A5F] focus:ring-2 focus:ring-[#1E3A5F]/15"
            />
          </div>
          <AnnouncementRichEditor
            value={editorState.fullContent}
            disabled={pending}
            onChange={html => {
              setEditorState(prev => (prev ? { ...prev, fullContent: html } : null));
              setEditorError("");
            }}
          />
          {editorError && <p role="alert" className="text-sm font-medium text-[#863846]">{editorError}</p>}
          <div className="flex flex-wrap gap-3">
            <button
              type="submit"
              disabled={pending}
              className="rounded-[10px] bg-[#1E3A5F] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#152B47] disabled:opacity-50"
            >
              {pending ? "Saving…" : "Save draft"}
            </button>
          </div>
        </form>
      )}

      {filtered.length ? (
        <ul className="space-y-3.5">
          {filtered.map(item => {
            const latest = item.latest;
            const isLive = item.liveRevisionId === latest.id;
            const statusText = announcementStatusLabel(latest.status, isLive);
            const hasSeparateLive = Boolean(item.live && item.live.id !== latest.id);
            return (
              <li
                key={item.id}
                className="rounded-2xl border border-[#E4E7EC] bg-white p-5 shadow-[0_2px_12px_rgba(15,34,61,0.04)]"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h3 className="font-display text-base font-semibold text-[#162032]">{latest.title}</h3>
                    <p className="mt-1 text-xs text-[#697586]">
                      Revision {latest.number} · Version {latest.version} · Updated {formatTime(latest.updatedAt)}
                      {item.isOnHomepage ? " · Shown on homepage" : ""}
                    </p>
                  </div>
                  <StatusPill label={statusText} tone={toneForStatus(latest.status, isLive)} />
                </div>

                <p className="mt-2.5 whitespace-pre-wrap wrap-anywhere text-sm leading-relaxed text-[#4B5565]">
                  {latest.summary}
                </p>

                {hasAnnouncementFullContent(latest.fullContent) && (
                  <details
                    open={latest.status === "IN_REVIEW" || latest.status === "APPROVED"}
                    className="mt-3 rounded-xl border border-[#E4E7EC] bg-[#F7F8FA] px-4 py-3"
                  >
                    <summary className="cursor-pointer text-xs font-semibold uppercase tracking-wide text-[#1E3A5F]">
                      Full information preview
                    </summary>
                    <div className="mt-3 rounded-[10px] border border-[#E4E7EC] bg-white p-4">
                      <AnnouncementBody html={latest.fullContent} mode="staff" />
                    </div>
                  </details>
                )}

                {hasSeparateLive && item.live && (
                  <p className="mt-3 rounded-[10px] border border-[#E4E7EC] bg-[#F7F8FA] px-3.5 py-2.5 text-xs text-[#4B5565]">
                    <span className="font-semibold text-[#162032]">Currently live:</span> {item.live.title} — {item.live.summary}
                  </p>
                )}

                {latest.feedback && (
                  <p className="mt-3 rounded-[10px] border border-[#863846]/25 bg-[#F7ECEE]/55 px-3.5 py-2.5 text-xs text-[#863846]">
                    <strong>Reviewer feedback ({latest.feedback.actorName}):</strong> {latest.feedback.reason}
                  </p>
                )}

                {latest.revertNote && (
                  <p className="mt-3 rounded-[10px] border border-[#863846]/25 bg-[#F7ECEE]/55 px-3.5 py-2.5 text-xs text-[#863846]">
                    <strong>Sent back from History ({latest.revertNote.actorName}):</strong> {latest.revertNote.reason}
                  </p>
                )}

                {item.lastWithdrawal && (
                  <p className="mt-3 rounded-[10px] border border-[#863846]/25 bg-[#F7ECEE]/55 px-3.5 py-2.5 text-xs text-[#863846]">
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
                            fullContent: latest.fullContent,
                            revertNote: latest.revertNote,
                          });
                        }}
                        className="rounded-[10px] border border-[#CBD2DC] bg-white px-3.5 py-2 text-xs font-semibold text-[#162032] transition hover:bg-[#F7F8FA]"
                      >
                        Edit draft
                      </button>
                      <button
                        type="button"
                        onClick={() => openAction({ kind: "submit", item })}
                        className="rounded-[10px] bg-[#1E3A5F] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#152B47]"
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
                      className="rounded-[10px] border border-[#CBD2DC] bg-white px-3.5 py-2 text-xs font-semibold text-[#162032] transition hover:bg-[#F7F8FA]"
                    >
                      Edit as draft
                    </button>
                  )}
                  {canEdit && ["IN_REVIEW", "APPROVED"].includes(latest.status) && (
                    <button
                      type="button"
                      disabled={pending}
                      onClick={() => startNewDraft(item, true)}
                      className="rounded-[10px] border border-[#CBD2DC] bg-white px-3.5 py-2 text-xs font-semibold text-[#162032] transition hover:bg-[#F7F8FA]"
                    >
                      Replace with new draft
                    </button>
                  )}

                  {canReview && latest.status === "IN_REVIEW" && (
                    <>
                      <button
                        type="button"
                        onClick={() => openAction({ kind: "requestChanges", item })}
                        className="rounded-[10px] border border-[#CBD2DC] bg-white px-3.5 py-2 text-xs font-semibold text-[#863846] transition hover:bg-[#F7ECEE]/50"
                      >
                        Request changes
                      </button>
                      <button
                        type="button"
                        onClick={() => openAction({ kind: "approve", item })}
                        className="rounded-[10px] bg-[#1E3A5F] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#152B47]"
                      >
                        Approve
                      </button>
                    </>
                  )}
                  {canReview && latest.status === "APPROVED" && (
                    <button
                      type="button"
                      onClick={() => {
                        if (!item.liveRevisionId && atMaxLiveLimit) {
                          openLimitPopup("publish");
                          return;
                        }
                        openAction({ kind: "publish", item, operationId: newOperationId() });
                      }}
                      className="rounded-[10px] bg-[#1E3A5F] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#152B47]"
                    >
                      Publish now
                    </button>
                  )}
                  {canReview && item.liveRevisionId && (
                    <button
                      type="button"
                      onClick={() => openAction({ kind: "withdraw", item })}
                      className="rounded-[10px] border border-[#CBD2DC] bg-white px-3.5 py-2 text-xs font-semibold text-[#863846] transition hover:bg-[#F7ECEE]/50"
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
        <p className="rounded-2xl border border-[#E4E7EC] bg-white p-6 text-sm text-[#697586]">
          No matching notices. When no notices are live, the public homepage hides the Announcements section.
        </p>
      )}

      <dialog
        ref={dialogRef}
        aria-labelledby="notice-dialog-title"
        onClose={() => setDialogAction(null)}
        onCancel={event => { if (pending) event.preventDefault(); }}
        onClick={event => { if (!pending && event.target === event.currentTarget) closeAction(); }}
        className="m-auto max-h-[90dvh] w-[calc(100%_-_2rem)] max-w-xl overflow-y-auto rounded-[20px] border border-[#E4E7EC] bg-white p-6 shadow-[0_20px_48px_-8px_rgba(15,34,61,0.22)] backdrop:bg-[#162032]/45 backdrop:backdrop-blur-xs sm:p-8"
      >
        {dialogAction && (
          <form onSubmit={confirmDialogAction} noValidate className="space-y-4">
            <StatusPill
              label={
                dialogAction.kind === "withdraw"
                  ? "Immediate reviewer action"
                  : dialogAction.kind === "requestChanges"
                    ? "Return for revision"
                    : dialogAction.kind === "publish"
                      ? "Explicit release confirmation"
                      : "Editorial action"
              }
              tone={
                dialogAction.kind === "withdraw" || dialogAction.kind === "requestChanges"
                  ? "changes"
                  : dialogAction.kind === "publish" || dialogAction.kind === "approve"
                    ? "approved"
                    : "review"
              }
            />

            <h2 id="notice-dialog-title" className="font-display text-2xl font-bold text-[#162032]">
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

            <p className="text-sm font-semibold text-[#162032]">{dialogAction.item.latest.title}</p>
            <p className="text-sm leading-relaxed text-[#4B5565]">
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
                <div className="flex items-baseline justify-between gap-2">
                  <label htmlFor="notice-reason" className="block text-sm font-semibold text-[#162032]">
                    Reason (required)
                  </label>
                  <p className="text-xs text-[#697586]">
                    {Array.from(reason.trim()).length} / {reviewReasonLimit} characters
                  </p>
                </div>
                <textarea
                  id="notice-reason"
                  name="reason"
                  rows={3}
                  value={reason}
                  disabled={pending}
                  onChange={event => { setReason(event.target.value); setReasonError(""); }}
                  className={`mt-1.5 w-full rounded-[10px] border bg-white p-3 text-sm text-[#162032] outline-none transition focus:ring-2 ${
                    reasonError
                      ? "border-[#863846] focus:border-[#863846] focus:ring-[#863846]/15"
                      : "border-[#CBD2DC] focus:border-[#1E3A5F] focus:ring-[#1E3A5F]/15"
                  }`}
                />
                {reasonError && <p role="alert" className="mt-2 text-sm font-medium text-[#863846]">{reasonError}</p>}
              </div>
            )}

            {dialogError && <p role="alert" className="text-sm font-medium text-[#863846]">{dialogError}</p>}

            <div className="flex flex-wrap gap-3 pt-2">
              <button
                type="button"
                disabled={pending}
                onClick={closeAction}
                className="flex-1 rounded-[10px] border border-[#CBD2DC] bg-white px-4 py-2.5 text-sm font-semibold text-[#162032] transition hover:bg-[#F7F8FA] disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={pending}
                className={`flex-1 rounded-[10px] px-4 py-2.5 text-sm font-semibold transition disabled:opacity-50 ${
                  dialogAction.kind === "withdraw"
                    ? "border border-[#863846] bg-[#863846] text-white hover:bg-[#702D3A]"
                    : "bg-[#1E3A5F] text-white hover:bg-[#152B47]"
                }`}
              >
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

      <dialog
        ref={limitDialogRef}
        aria-labelledby="notice-limit-dialog-title"
        onClose={() => setLimitPopupOpen(false)}
        onClick={event => { if (event.target === event.currentTarget) closeLimitPopup(); }}
        className="m-auto max-h-[90dvh] w-[calc(100%_-_2rem)] max-w-md overflow-y-auto rounded-[20px] border border-[#E4E7EC] bg-white p-6 shadow-[0_20px_48px_-8px_rgba(15,34,61,0.22)] backdrop:bg-[#162032]/45 backdrop:backdrop-blur-xs sm:p-7"
      >
        <div className="space-y-4">
          <StatusPill label={`Limit reached · ${liveCount} / ${MAX_ACTIVE_ANNOUNCEMENTS} live`} tone="changes" />
          <h2 id="notice-limit-dialog-title" className="font-display text-xl font-bold text-[#162032]">
            5 running announcements already live
          </h2>
          <p className="text-sm leading-relaxed text-[#4B5565]">
            {limitPopupContext === "publish"
              ? `There are already ${MAX_ACTIVE_ANNOUNCEMENTS} running announcements live on the homepage. Withdraw one live announcement before publishing another.`
              : `There are already ${MAX_ACTIVE_ANNOUNCEMENTS} running announcements live on the homepage. You need to withdraw one existing live announcement before adding another.`}
          </p>
          <div className="flex flex-wrap gap-2.5 pt-2">
            <button
              type="button"
              onClick={closeLimitPopup}
              className="flex-1 rounded-[10px] border border-[#CBD2DC] bg-white px-4 py-2.5 text-sm font-semibold text-[#162032] transition hover:bg-[#F7F8FA]"
            >
              Close
            </button>
            <button
              type="button"
              onClick={() => {
                setFilter("homepage");
                closeLimitPopup();
              }}
              className="flex-1 rounded-[10px] bg-[#1E3A5F] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#152B47]"
            >
              View live notices
            </button>
          </div>
        </div>
      </dialog>
    </div>
  );
}
