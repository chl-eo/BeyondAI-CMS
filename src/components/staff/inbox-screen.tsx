"use client";

import { useRef, useState } from "react";
import { INQUIRY_TOPICS } from "@/features/inquiries/rules";
import type { InquiryDetail, InquiryListItem } from "@/server/inquiries/inbox";

function formatTime(value: string) {
  return new Date(value).toLocaleString("en-SG", {
    timeZone: "Asia/Singapore",
    dateStyle: "medium",
    timeStyle: "short",
  }) + " SGT";
}

export function InboxScreen({ initialItems }: { initialItems: InquiryListItem[] }) {
  const [items, setItems] = useState<InquiryListItem[]>(initialItems);
  const [statusFilter, setStatusFilter] = useState<"All" | "New" | "Handled">("All");
  const [topicFilter, setTopicFilter] = useState<string>("All topics");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<InquiryDetail | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [updating, setUpdating] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const itemButtonRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const backButtonRef = useRef<HTMLButtonElement>(null);

  const filtered = items.filter(item => {
    const matchesStatus = statusFilter === "All" || (statusFilter === "Handled") === item.handled;
    const matchesTopic = topicFilter === "All topics" || item.topic === topicFilter;
    return matchesStatus && matchesTopic;
  });

  async function openInquiry(id: string) {
    setSelectedId(id);
    setDetail(null);
    setErrorMessage("");
    setLoadingDetail(true);
    try {
      const response = await fetch(`/api/staff/inquiries/${id}`);
      const result: { inquiry?: InquiryDetail; message?: string } = await response.json();
      if (!response.ok || !result.inquiry) {
        setErrorMessage(result.message || "Could not load this inquiry.");
        return;
      }
      setDetail(result.inquiry);
      queueMicrotask(() => backButtonRef.current?.focus());
    } catch {
      setErrorMessage("Could not load this inquiry. Please try again.");
    } finally {
      setLoadingDetail(false);
    }
  }

  function closeDetail() {
    const previousId = selectedId;
    setSelectedId(null);
    setDetail(null);
    setErrorMessage("");
    if (previousId) {
      queueMicrotask(() => itemButtonRefs.current[previousId]?.focus());
    }
  }

  async function toggleHandled() {
    if (!detail || updating) return;
    setUpdating(true);
    setErrorMessage("");
    try {
      const response = await fetch(`/api/staff/inquiries/${detail.id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ handled: !detail.handled }),
      });
      const result: { inquiry?: InquiryDetail; message?: string } = await response.json();
      if (!response.ok || !result.inquiry) {
        setErrorMessage(result.message || "Could not update inquiry status.");
        return;
      }
      const updated = result.inquiry;
      setDetail(updated);
      setItems(prev => prev.map(item => (item.id === updated.id ? { ...item, handled: updated.handled } : item)));
    } catch {
      setErrorMessage("Could not update inquiry status. Please try again.");
    } finally {
      setUpdating(false);
    }
  }

  function clearFilters() {
    setStatusFilter("All");
    setTopicFilter("All topics");
    setSelectedId(null);
    setDetail(null);
  }

  return (
    <div className="mt-8 grid gap-6 lg:grid-cols-[340px_minmax(0,1fr)]">
      <section aria-label="Inquiry list" className={selectedId ? "hidden lg:block" : "block"}>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="inbox-status" className="block text-xs font-semibold uppercase tracking-wide text-neutral-600">Status</label>
            <select
              id="inbox-status"
              name="status"
              value={statusFilter}
              onChange={event => { setStatusFilter(event.target.value as "All" | "New" | "Handled"); setSelectedId(null); setDetail(null); }}
              className="mt-1.5 w-full border border-neutral-400 bg-white px-3 py-2 text-sm"
            >
              <option value="All">All</option>
              <option value="New">New</option>
              <option value="Handled">Handled</option>
            </select>
          </div>
          <div>
            <label htmlFor="inbox-topic" className="block text-xs font-semibold uppercase tracking-wide text-neutral-600">Topic</label>
            <select
              id="inbox-topic"
              name="topic"
              value={topicFilter}
              onChange={event => { setTopicFilter(event.target.value); setSelectedId(null); setDetail(null); }}
              className="mt-1.5 w-full border border-neutral-400 bg-white px-3 py-2 text-sm"
            >
              <option value="All topics">All topics</option>
              {INQUIRY_TOPICS.map(topic => (
                <option key={topic} value={topic}>{topic}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="mt-4 space-y-2">
          {filtered.length ? (
            filtered.map(item => (
              <button
                key={item.id}
                ref={element => { itemButtonRefs.current[item.id] = element; }}
                type="button"
                aria-current={selectedId === item.id ? "true" : undefined}
                onClick={() => openInquiry(item.id)}
                className={`block w-full border p-4 text-left ${selectedId === item.id ? "border-neutral-900 bg-neutral-100" : "border-neutral-300 bg-white hover:bg-neutral-50"}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold">{item.topic}</span>
                  <span className={`px-2 py-0.5 text-xs font-semibold ${item.handled ? "bg-neutral-200 text-neutral-800" : "bg-neutral-900 text-white"}`}>
                    {item.handled ? "Handled" : "New"}
                  </span>
                </div>
                <p className="mt-1.5 text-xs text-neutral-600">
                  #{item.shortId} · {formatTime(item.createdAt)}
                </p>
              </button>
            ))
          ) : (
            <div className="border border-neutral-300 p-4 text-sm text-neutral-600">
              <p>No matching inquiries.</p>
              {(statusFilter !== "All" || topicFilter !== "All topics") && (
                <button type="button" onClick={clearFilters} className="mt-3 border border-neutral-500 bg-white px-3 py-2 text-sm font-semibold text-neutral-900">
                  Clear filters
                </button>
              )}
            </div>
          )}
        </div>
      </section>

      <section aria-label="Inquiry detail" className={selectedId ? "block" : "hidden lg:block"}>
        {loadingDetail ? (
          <div className="border border-neutral-300 p-6 text-sm text-neutral-600">Loading inquiry…</div>
        ) : detail ? (
          <article className="border border-neutral-400 p-5 sm:p-6">
            <button
              ref={backButtonRef}
              type="button"
              onClick={closeDetail}
              className="mb-4 border border-neutral-400 px-3 py-2 text-sm font-semibold lg:hidden"
            >
              Back to inbox
            </button>

            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-neutral-200 pb-4">
              <div>
                <h2 className="text-xl font-semibold">{detail.topic}</h2>
                <p className="mt-1 text-xs text-neutral-600">
                  #{detail.shortId} · Received <time dateTime={detail.createdAt}>{formatTime(detail.createdAt)}</time>
                </p>
              </div>
              <span className={`px-2.5 py-1 text-xs font-semibold ${detail.handled ? "bg-neutral-200 text-neutral-900" : "bg-neutral-900 text-white"}`}>
                {detail.handled ? "Handled" : "New"}
              </span>
            </div>

            <div className="mt-5 border border-neutral-300 bg-neutral-100 p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-neutral-600">Reply email</p>
              <p className="mt-1 wrap-anywhere text-sm font-medium">{detail.replyEmail}</p>
            </div>

            <div className="mt-5">
              <h3 className="text-sm font-semibold text-neutral-700">Message</h3>
              <p className="mt-2 whitespace-pre-wrap wrap-anywhere border border-neutral-200 p-4 text-sm text-neutral-900">
                {detail.message}
              </p>
            </div>

            <p className="mt-4 text-xs text-neutral-600">
              Reply outside the CMS. Reading an inquiry keeps it New, and changing status sends no email.
            </p>

            {errorMessage && <p role="alert" className="mt-3 text-sm font-semibold">{errorMessage}</p>}

            <div className="mt-5">
              <button
                type="button"
                disabled={updating}
                onClick={toggleHandled}
                className="bg-neutral-900 px-5 py-3 text-sm font-semibold text-white disabled:opacity-50"
              >
                {updating ? "Updating…" : detail.handled ? "Reopen inquiry" : "Mark as handled"}
              </button>
            </div>
          </article>
        ) : (
          <div className="border border-neutral-300 bg-neutral-50 p-6">
            <h2 className="text-base font-semibold">Select an inquiry</h2>
            <p className="mt-2 text-sm text-neutral-600">
              Open a message from the list to view the reply address and full question. Only the editor has access to this inbox.
            </p>
            {errorMessage && <p role="alert" className="mt-3 text-sm font-semibold">{errorMessage}</p>}
          </div>
        )}
      </section>
    </div>
  );
}
