"use client";

import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import {
  INQUIRY_MESSAGE_LIMIT,
  INQUIRY_TOPICS,
  validateInquiryInput,
  type InquiryTopic,
} from "@/features/inquiries/rules";

type InquiryContextValue = {
  openInquiry: (topic: InquiryTopic, trigger?: HTMLElement | null) => void;
};

const InquiryContext = createContext<InquiryContextValue | null>(null);

function newSubmissionId() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return "00000000-0000-4000-8000-000000000000";
}

export function InquiryTriggerButton({
  topic,
  label,
  className,
}: {
  topic: InquiryTopic;
  label: string;
  className?: string;
}) {
  const ctx = useContext(InquiryContext);
  return (
    <button
      type="button"
      onClick={event => ctx?.openInquiry(topic, event.currentTarget)}
      className={className}
    >
      {label}
    </button>
  );
}

export function InquiryDialogProvider({
  children,
  isPreview = false,
}: {
  children: ReactNode;
  isPreview?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [topic, setTopic] = useState<InquiryTopic>("Admissions");
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [submissionId, setSubmissionId] = useState("");
  const [pending, setPending] = useState(false);
  const [submitted, setSubmitted] = useState<{ duplicate: boolean } | null>(null);
  const [errorMessage, setErrorMessage] = useState("");
  const [errorField, setErrorField] = useState<"topic" | "email" | "message" | null>(null);

  const dialogRef = useRef<HTMLDialogElement>(null);
  const triggerRef = useRef<HTMLElement | null>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const messageRef = useRef<HTMLTextAreaElement>(null);
  const topicRef = useRef<HTMLSelectElement>(null);

  useEffect(() => {
    if (!open) return;
    const previous = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    return () => { document.documentElement.style.overflow = previous; };
  }, [open]);

  function openInquiry(initialTopic: InquiryTopic, trigger?: HTMLElement | null) {
    triggerRef.current = trigger ?? (document.activeElement instanceof HTMLElement ? document.activeElement : null);
    setTopic(initialTopic);
    setEmail("");
    setMessage("");
    setSubmissionId(newSubmissionId());
    setSubmitted(null);
    setErrorMessage("");
    setErrorField(null);
    setOpen(true);
    dialogRef.current?.showModal();
  }

  function closeInquiry() {
    if (pending) return;
    dialogRef.current?.close();
    setOpen(false);
    triggerRef.current?.focus();
  }

  async function submitForm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || isPreview) return;

    const checked = validateInquiryInput({ topic, email, message, submissionId });
    if (!checked.valid) {
      setErrorMessage(checked.message);
      setErrorField(checked.field ?? null);
      if (checked.field === "email") emailRef.current?.focus();
      else if (checked.field === "message") messageRef.current?.focus();
      else if (checked.field === "topic") topicRef.current?.focus();
      return;
    }

    setPending(true);
    setErrorMessage("");
    setErrorField(null);
    try {
      const response = await fetch("/api/inquiries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ topic, email, message, submissionId }),
      });
      const result: { status?: string; duplicate?: boolean; message?: string; field?: "topic" | "email" | "message" } = await response.json();
      if (response.ok && result.status === "received") {
        setSubmitted({ duplicate: Boolean(result.duplicate) });
        return;
      }
      setErrorMessage(result.message || "Could not send your question right now. Please try again.");
      setErrorField(result.field ?? null);
      if (result.field === "email") emailRef.current?.focus();
      else if (result.field === "message") messageRef.current?.focus();
    } catch {
      setErrorMessage("Could not send your question. Retry to submit safely without creating a duplicate.");
    } finally {
      setPending(false);
    }
  }

  return (
    <InquiryContext.Provider value={{ openInquiry }}>
      {children}
      <dialog
        ref={dialogRef}
        aria-labelledby="inquiry-dialog-title"
        onClose={() => {
          setOpen(false);
          triggerRef.current?.focus();
        }}
        onCancel={event => { if (pending) event.preventDefault(); }}
        onClick={event => { if (!pending && event.target === event.currentTarget) closeInquiry(); }}
        onKeyDown={event => {
          if (event.key !== "Tab") return;
          const controls = event.currentTarget.querySelectorAll<HTMLElement>("a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled)");
          const first = controls[0];
          const last = controls[controls.length - 1];
          if (!first) event.preventDefault();
          else if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
          else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
        }}
        className="m-auto max-h-[90dvh] w-[calc(100%_-_2rem)] max-w-xl overflow-y-auto border border-neutral-400 bg-white p-6 backdrop:bg-black/40 sm:p-8"
      >
        <div className="flex items-start justify-between gap-4 border-b border-neutral-200 pb-4">
          <h2 id="inquiry-dialog-title" className="text-2xl font-semibold">
            {submitted ? "Question received" : "Ask a question"}
          </h2>
          <button type="button" disabled={pending} onClick={closeInquiry} className="border border-neutral-500 px-3 py-2 text-sm font-semibold disabled:opacity-50">
            Close
          </button>
        </div>

        {submitted ? (
          <div className="mt-5 space-y-4">
            <p role="status" className="text-sm font-medium text-neutral-800">
              {submitted.duplicate
                ? "Your question was already received. No duplicate record was created."
                : "Your question has been saved privately for the Mindspire University editor."}
            </p>
            <p className="text-sm text-neutral-600">
              No outbound email is sent in this local application.
            </p>
            <button type="button" onClick={closeInquiry} className="bg-neutral-900 px-5 py-3 text-sm font-semibold text-white">
              Back to page
            </button>
          </div>
        ) : (
          <form onSubmit={submitForm} noValidate className="mt-5 space-y-4">
            <div>
              <label htmlFor="inquiry-topic" className="block text-sm font-semibold">Topic</label>
              <select
                ref={topicRef}
                id="inquiry-topic"
                name="topic"
                value={topic}
                disabled={pending || isPreview}
                aria-invalid={errorField === "topic"}
                onChange={event => { setTopic(event.target.value as InquiryTopic); setErrorMessage(""); setErrorField(null); }}
                className="mt-2 w-full border border-neutral-400 bg-white px-3 py-3 text-base disabled:bg-neutral-100"
              >
                {INQUIRY_TOPICS.map(item => (
                  <option key={item} value={item}>{item}</option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="inquiry-email" className="block text-sm font-semibold">Reply email</label>
              <input
                ref={emailRef}
                id="inquiry-email"
                name="email"
                type="email"
                placeholder="you@example.com"
                value={email}
                disabled={pending || isPreview}
                aria-invalid={errorField === "email"}
                onChange={event => { setEmail(event.target.value); setErrorMessage(""); setErrorField(null); }}
                className="mt-2 w-full border border-neutral-400 px-3 py-3 text-base disabled:bg-neutral-100"
              />
            </div>

            <div>
              <label htmlFor="inquiry-message" className="block text-sm font-semibold">Message</label>
              <textarea
                ref={messageRef}
                id="inquiry-message"
                name="message"
                rows={4}
                value={message}
                disabled={pending || isPreview}
                aria-invalid={errorField === "message"}
                aria-describedby="inquiry-message-count"
                onChange={event => { setMessage(event.target.value); setErrorMessage(""); setErrorField(null); }}
                className="mt-2 w-full border border-neutral-400 p-3 text-base disabled:bg-neutral-100"
              />
              <p id="inquiry-message-count" className="mt-1 text-xs text-neutral-600">
                {Array.from(message.trim()).length} / {INQUIRY_MESSAGE_LIMIT} characters
              </p>
            </div>

            <p className="border-l-2 border-neutral-400 bg-neutral-100 p-3 text-xs text-neutral-700">
              Only the editor sees your reply email and message. Use fictional data. Demo inquiries are stored locally and no email is sent.
            </p>

            {isPreview && (
              <p className="text-sm font-medium text-neutral-700">
                Inquiry submission is disabled in private preview.
              </p>
            )}

            {errorMessage && (
              <p role="alert" className="text-sm font-semibold">{errorMessage}</p>
            )}

            <div className="flex flex-wrap gap-3 pt-2">
              <button type="button" disabled={pending} onClick={closeInquiry} className="flex-1 border border-neutral-500 px-4 py-3 text-sm font-semibold disabled:opacity-50">
                Cancel
              </button>
              <button type="submit" disabled={pending || isPreview} className="flex-1 bg-neutral-900 px-4 py-3 text-sm font-semibold text-white disabled:opacity-50">
                {pending ? "Sending…" : "Send question"}
              </button>
            </div>
          </form>
        )}
      </dialog>
    </InquiryContext.Provider>
  );
}
