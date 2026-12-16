"use client";

import { useRef, useState } from "react";
import { INQUIRY_TOPICS } from "@/features/inquiries/rules";
import type { InquiryDetail, InquiryListItem } from "@/server/inquiries/inbox";
import { StatusPill } from "./status-pill";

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

  const topicOptions = Array.from(new Set([...INQUIRY_TOPICS, ...items.map(item => item.topic)]));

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
    <div className="mt-6 grid gap-5 lg:grid-cols-[340px_minmax(0,1fr)]">
      <section aria-label="Inquiry list" className={selectedId ? "hidden lg:block" : "block"}>
        <div className="grid grid-cols-2 gap-3 rounded-2xl border border-[#E4E7EC] bg-white p-4 shadow-[0_2px_10px_rgba(15,34,61,0.03)]">
          <div>
            <label htmlFor="inbox-status" className="block text-xs font-semibold uppercase tracking-wide text-[#697586]">
              Status
            </label>
            <select
              id="inbox-status"
              name="status"
              value={statusFilter}
              onChange={event => {
                setStatusFilter(event.target.value as "All" | "New" | "Handled");
                setSelectedId(null);
                setDetail(null);
              }}
              className="mt-1.5 w-full rounded-[10px] border border-[#CBD2DC] bg-white px-2.5 py-2 text-sm text-[#162032] outline-none focus:border-[#1E3A5F]"
            >
              <option value="All">All</option>
              <option value="New">New</option>
              <option value="Handled">Handled</option>
            </select>
          </div>
          <div>
            <label htmlFor="inbox-topic" className="block text-xs font-semibold uppercase tracking-wide text-[#697586]">
              Topic
            </label>
            <select
              id="inbox-topic"
              name="topic"
              value={topicFilter}
              onChange={event => {
                setTopicFilter(event.target.value);
                setSelectedId(null);
                setDetail(null);
              }}
              className="mt-1.5 w-full rounded-[10px] border border-[#CBD2DC] bg-white px-2.5 py-2 text-sm text-[#162032] outline-none focus:border-[#1E3A5F]"
            >
              <option value="All topics">All topics</option>
              {topicOptions.map(topic => (
                <option key={topic} value={topic}>{topic}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="mt-3.5 space-y-2.5">
          {filtered.length ? (
            filtered.map(item => (
              <button
                key={item.id}
                ref={element => { itemButtonRefs.current[item.id] = element; }}
                type="button"
                aria-current={selectedId === item.id ? "true" : undefined}
                onClick={() => openInquiry(item.id)}
                className={`block w-full rounded-2xl border p-4 text-left transition ${
                  selectedId === item.id
                    ? "border-[1.5px] border-[#1E3A5F] bg-white shadow-[0_4px_14px_rgba(15,34,61,0.06)]"
                    : "border-[#E4E7EC] bg-white hover:border-[#CBD2DC]"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-[#162032]">{item.topic}</span>
                  <StatusPill label={item.handled ? "Handled" : "New"} tone={item.handled ? "live" : "review"} />
                </div>
                <p className="mt-1.5 text-xs text-[#697586]">
                  #{item.shortId} · {formatTime(item.createdAt)}
                </p>
              </button>
            ))
          ) : (
            <div className="rounded-2xl border border-[#E4E7EC] bg-white p-5 text-sm text-[#697586]">
              <p>No matching inquiries.</p>
              {(statusFilter !== "All" || topicFilter !== "All topics") && (
                <button
                  type="button"
                  onClick={clearFilters}
                  className="mt-3 rounded-[10px] border border-[#CBD2DC] bg-white px-3.5 py-2 text-xs font-semibold text-[#162032] transition hover:bg-[#F7F8FA]"
                >
                  Clear filters
                </button>
              )}
            </div>
          )}
        </div>
      </section>

      <section aria-label="Inquiry detail" className={selectedId ? "block" : "hidden lg:block"}>
        {loadingDetail ? (
          <div className="rounded-2xl border border-[#E4E7EC] bg-white p-6 text-sm text-[#697586]">
            Loading inquiry…
          </div>
        ) : detail ? (
          <article className="rounded-2xl border border-[#E4E7EC] bg-white p-6 shadow-[0_2px_12px_rgba(15,34,61,0.04)]">
            <button
              ref={backButtonRef}
              type="button"
              onClick={closeDetail}
              className="mb-4 rounded-[10px] border border-[#CBD2DC] bg-white px-3.5 py-2 text-xs font-semibold text-[#162032] lg:hidden"
            >
              Back to inbox
            </button>

            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E4E7EC] pb-4">
              <div>
                <h2 className="font-display text-xl font-semibold text-[#162032]">{detail.topic}</h2>
                <p className="mt-1 text-xs text-[#697586]">
                  #{detail.shortId} · Received <time dateTime={detail.createdAt}>{formatTime(detail.createdAt)}</time>
                </p>
              </div>
              <StatusPill label={detail.handled ? "Handled" : "New"} tone={detail.handled ? "live" : "review"} />
            </div>

            <div className="mt-5 rounded-[12px] border border-[#E4E7EC] bg-[#F7F8FA] p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-[#697586]">Reply email</p>
              <p className="mt-1 wrap-anywhere text-sm font-semibold text-[#162032]">{detail.replyEmail}</p>
            </div>

            <div className="mt-4 rounded-[12px] border border-[#E4E7EC] bg-[#F7F8FA] p-4">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-[#697586]">Message</h3>
              <p className="mt-2 whitespace-pre-wrap wrap-anywhere text-sm leading-relaxed text-[#162032]">
                {detail.message}
              </p>
            </div>

            <p className="mt-4 text-xs text-[#697586]">
              Reply outside the CMS. Reading an inquiry keeps it New, and changing status sends no email.
            </p>

            {errorMessage && (
              <p role="alert" className="mt-3 text-sm font-medium text-[#863846]">{errorMessage}</p>
            )}

            <div className="mt-5">
              <button
                type="button"
                disabled={updating}
                onClick={toggleHandled}
                className="rounded-[10px] bg-[#1E3A5F] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#152B47] disabled:opacity-50"
              >
                {updating ? "Updating…" : detail.handled ? "Reopen inquiry" : "Mark as handled"}
              </button>
            </div>
          </article>
        ) : (
          <div className="rounded-2xl border border-[#E4E7EC] bg-white p-8 shadow-[0_2px_12px_rgba(15,34,61,0.04)]">
            <h2 className="font-display text-base font-semibold text-[#162032]">Select an inquiry</h2>
            <p className="mt-2 text-sm leading-relaxed text-[#697586]">
              Open a message from the list to view the reply address and full question. Only the editor has access to this inbox.
            </p>
            {errorMessage && <p role="alert" className="mt-3 text-sm font-medium text-[#863846]">{errorMessage}</p>}
          </div>
        )}
      </section>
    </div>
  );
}
