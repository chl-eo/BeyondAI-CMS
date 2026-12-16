export type StatusTone = "draft" | "review" | "changes" | "approved" | "live" | "archived";

const DOT_COLOR: Record<StatusTone, string> = {
  draft: "bg-[#94A3B8]",
  review: "bg-[#B5893D]",
  changes: "bg-[#A64D5D]",
  approved: "bg-[#3E608C]",
  live: "bg-[#3D7A57]",
  archived: "bg-[#9AA3B2]",
};

export function toneForStatus(status: string, isLive = false): StatusTone {
  if (isLive || status === "PUBLISHED" || status === "LIVE" || status === "HANDLED") return "live";
  if (status === "IN_REVIEW" || status === "NEW") return "review";
  if (status === "CHANGES_REQUESTED" || status === "WITHDRAWN") return "changes";
  if (status === "APPROVED") return "approved";
  if (status === "REPLACED" || status === "ARCHIVED") return "archived";
  return "draft";
}

export function StatusPill({ label, tone }: { label: string; tone: StatusTone }) {
  return (
    <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[#E4E7EC] bg-white px-2.5 py-1 text-xs font-medium text-[#162032] shadow-[0_1px_2px_rgba(15,34,61,0.03)]">
      <span aria-hidden="true" className={`h-1.5 w-1.5 rounded-full ${DOT_COLOR[tone]}`} />
      <span>{label}</span>
    </span>
  );
}
