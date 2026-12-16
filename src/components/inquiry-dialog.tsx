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
  showArrow = false,
  onBeforeOpen,
}: {
  topic: InquiryTopic;
  label: string;
  className?: string;
  showArrow?: boolean;
  onBeforeOpen?: () => void;
}) {
  const ctx = useContext(InquiryContext);
  return (
    <button
      type="button"
      onClick={event => {
        onBeforeOpen?.();
        ctx?.openInquiry(topic, event.currentTarget);
      }}
      className={className}
    >
      <span>{label}</span>
      {showArrow && (
        <span aria-hidden="true" className="ml-1.5">
          →
        </span>
      )}
    </button>
  );
}

export function InquiryDialogProvider({
  children,
  isPreview = false,
  topics = INQUIRY_TOPICS,
}: {
  children: ReactNode;
  isPreview?: boolean;
  topics?: readonly string[];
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
    return () => {
      document.documentElement.style.overflow = previous;
    };
  }, [open]);

  function openInquiry(initialTopic: InquiryTopic, trigger?: HTMLElement | null) {
    triggerRef.current =
      trigger ?? (document.activeElement instanceof HTMLElement ? document.activeElement : null);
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

    const checked = validateInquiryInput({ topic, email, message, submissionId }, topics);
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
      const result: {
        status?: string;
        duplicate?: boolean;
        message?: string;
        field?: "topic" | "email" | "message";
      } = await response.json();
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
        onCancel={event => {
          if (pending) event.preventDefault();
        }}
        onClick={event => {
          if (!pending && event.target === event.currentTarget) closeInquiry();
        }}
        onKeyDown={event => {
          if (event.key !== "Tab") return;
          const controls = event.currentTarget.querySelectorAll<HTMLElement>(
            "a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled)",
          );
          const first = controls[0];
          const last = controls[controls.length - 1];
          if (!first) event.preventDefault();
          else if (event.shiftKey && document.activeElement === first) {
            event.preventDefault();
            last.focus();
          } else if (!event.shiftKey && document.activeElement === last) {
            event.preventDefault();
            first.focus();
          }
        }}
        className="m-auto max-h-[90dvh] w-[calc(100%_-_2rem)] max-w-xl overflow-y-auto rounded-[20px] border border-[#E4EAF2] bg-white p-0 shadow-[0_20px_48px_-8px_rgba(11,30,56,0.28)] backdrop:bg-[#0B1E38]/60 backdrop:backdrop-blur-xs"
      >
        <div className="flex items-start justify-between gap-4 bg-[#0B1E38] px-6 py-5 text-white sm:px-7">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-sky-200">
              Admissions inquiry
            </p>
            <h2 id="inquiry-dialog-title" className="mt-1 font-display text-2xl font-bold">
              {submitted ? "Question received" : "Ask a question"}
            </h2>
          </div>
          <button
            type="button"
            disabled={pending}
            onClick={closeInquiry}
            className="rounded-full border border-white/30 bg-white/10 px-3.5 py-1.5 text-sm font-semibold text-white transition hover:bg-white/20 disabled:opacity-50"
          >
            Close
          </button>
        </div>

        <div className="p-6 sm:p-7">
          {submitted ? (
            <div className="space-y-4">
              <div className="rounded-2xl border border-[#DCFCE7] bg-[#DCFCE7]/60 p-4">
                <p role="status" className="text-sm font-semibold text-[#166534]">
                  {submitted.duplicate
                    ? "Your question was already received. No duplicate record was created."
                    : "Your question has been saved privately for the Mindspire University editor."}
                </p>
              </div>
              <p className="text-sm text-[#4E627A]">
                No outbound email is sent in this local application.
              </p>
              <button
                type="button"
                onClick={closeInquiry}
                className="inline-flex items-center justify-center rounded-full bg-[#1D6CE0] px-6 py-3 text-sm font-semibold text-white transition hover:bg-[#1557BA]"
              >
                Back to page
              </button>
            </div>
          ) : (
            <form onSubmit={submitForm} noValidate className="space-y-4">
              <div>
                <label htmlFor="inquiry-topic" className="block text-sm font-semibold text-[#0F223D]">
                  Topic
                </label>
                <select
                  ref={topicRef}
                  id="inquiry-topic"
                  name="topic"
                  value={topic}
                  disabled={pending || isPreview}
                  aria-invalid={errorField === "topic"}
                  onChange={event => {
                    setTopic(event.target.value as InquiryTopic);
                    setErrorMessage("");
                    setErrorField(null);
                  }}
                  className="mt-1.5 w-full rounded-[10px] border border-[#CBD5E1] bg-[#F6F8FB] px-3.5 py-2.5 text-base text-[#0F223D] outline-none transition focus:border-[#1D6CE0] focus:bg-white focus:ring-2 focus:ring-[#1D6CE0]/20 disabled:opacity-60"
                >
                  {topics.map(item => (
                    <option key={item} value={item}>
                      {item}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="inquiry-email" className="block text-sm font-semibold text-[#0F223D]">
                  Reply email
                </label>
                <input
                  ref={emailRef}
                  id="inquiry-email"
                  name="email"
                  type="email"
                  placeholder="you@example.com"
                  value={email}
                  disabled={pending || isPreview}
                  aria-invalid={errorField === "email"}
                  onChange={event => {
                    setEmail(event.target.value);
                    setErrorMessage("");
                    setErrorField(null);
                  }}
                  className={`mt-1.5 w-full rounded-[10px] border px-3.5 py-2.5 text-base text-[#0F223D] outline-none transition focus:bg-white focus:ring-2 disabled:opacity-60 ${
                    errorField === "email"
                      ? "border-[#9F1239] bg-[#FFE4E6]/30 focus:border-[#9F1239] focus:ring-[#9F1239]/20"
                      : "border-[#CBD5E1] bg-[#F6F8FB] focus:border-[#1D6CE0] focus:ring-[#1D6CE0]/20"
                  }`}
                />
              </div>

              <div>
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="inquiry-message" className="block text-sm font-semibold text-[#0F223D]">
                    Message
                  </label>
                  <p id="inquiry-message-count" className="text-xs font-medium text-[#4E627A]">
                    {Array.from(message.trim()).length} / {INQUIRY_MESSAGE_LIMIT} characters
                  </p>
                </div>
                <textarea
                  ref={messageRef}
                  id="inquiry-message"
                  name="message"
                  rows={4}
                  value={message}
                  disabled={pending || isPreview}
                  aria-invalid={errorField === "message"}
                  aria-describedby="inquiry-message-count"
                  onChange={event => {
                    setMessage(event.target.value);
                    setErrorMessage("");
                    setErrorField(null);
                  }}
                  className={`mt-1.5 w-full rounded-[10px] border p-3.5 text-base text-[#0F223D] outline-none transition focus:bg-white focus:ring-2 disabled:opacity-60 ${
                    errorField === "message"
                      ? "border-[#9F1239] bg-[#FFE4E6]/30 focus:border-[#9F1239] focus:ring-[#9F1239]/20"
                      : "border-[#CBD5E1] bg-[#F6F8FB] focus:border-[#1D6CE0] focus:ring-[#1D6CE0]/20"
                  }`}
                />
              </div>

              <p className="rounded-xl border border-[#E4EAF2] bg-[#EEF5FC] px-3.5 py-3 text-xs leading-relaxed text-[#4E627A]">
                Only the editor sees your reply email and message. Use fictional data. Demo inquiries are stored locally and no email is sent.
              </p>

              {isPreview && (
                <p className="text-sm font-medium text-[#4E627A]">
                  Inquiry submission is disabled in private preview.
                </p>
              )}

              {errorMessage && (
                <p role="alert" className="rounded-xl border border-[#FFE4E6] bg-[#FFE4E6]/60 px-3.5 py-2.5 text-sm font-semibold text-[#9F1239]">
                  {errorMessage}
                </p>
              )}

              <div className="flex flex-wrap gap-3 pt-2">
                <button
                  type="button"
                  disabled={pending}
                  onClick={closeInquiry}
                  className="flex-1 rounded-full border border-[#CBD5E1] bg-white px-5 py-3 text-sm font-semibold text-[#4E627A] transition hover:bg-[#F6F8FB] disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={pending || isPreview}
                  className="flex-1 rounded-full bg-[#1D6CE0] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#1557BA] disabled:opacity-50"
                >
                  {pending ? "Sending…" : "Send question"}
                </button>
              </div>
            </form>
          )}
        </div>
      </dialog>
    </InquiryContext.Provider>
  );
}
