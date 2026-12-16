import Link from "next/link";
import { previewPath, revisionStatusLabel } from "@/features/homepage/revision";
import type { RevisionSnapshot } from "@/server/homepage/preview";
import { StatusPill, toneForStatus } from "./status-pill";

function formatTime(value: string) {
  return new Date(value).toLocaleString("en-SG", {
    timeZone: "Asia/Singapore",
    dateStyle: "medium",
    timeStyle: "short",
  }) + " SGT";
}

export function SubmittedRevision({
  revision,
  actionHref,
  actionLabel,
}: {
  revision: RevisionSnapshot;
  actionHref?: string;
  actionLabel?: string;
}) {
  const statusLabel = revisionStatusLabel(revision.status);
  const label = revision.status === "IN_REVIEW"
    ? "Submitted homepage"
    : revision.status === "APPROVED"
      ? "Approved homepage"
      : "Homepage revision status";

  return (
    <section
      aria-label={label}
      className="rounded-2xl border border-[#E4E7EC] bg-white p-5 shadow-[0_2px_12px_rgba(15,34,61,0.04)]"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-base font-semibold text-[#162032]">
            Revision {revision.number} · {statusLabel}
          </h2>
          {revision.status === "IN_REVIEW" && (
            <p className="mt-1.5 text-sm text-[#4B5565]">
              This saved revision is locked for review. The public homepage is unchanged.
            </p>
          )}
          {revision.status === "APPROVED" && (
            <p className="mt-1.5 text-sm text-[#4B5565]">
              This revision is approved and waiting in Approved releases. The public homepage is unchanged.
            </p>
          )}
          {revision.status === "CHANGES_REQUESTED" && (
            <p className="mt-1.5 text-sm text-[#4B5565]">
              The reviewer returned this revision for changes. Start a revised draft to edit and resubmit.
            </p>
          )}
        </div>
        <StatusPill label={statusLabel} tone={toneForStatus(revision.status)} />
      </div>

      {revision.submission && (
        <p className="mt-2.5 text-xs text-[#697586]">
          Submitted by {revision.submission.actorName} · {formatTime(revision.submission.submittedAt)}
        </p>
      )}
      {revision.approval && (
        <p className="mt-1 text-xs text-[#697586]">
          Approved by {revision.approval.actorName} · {formatTime(revision.approval.approvedAt)}
        </p>
      )}
      {revision.feedback && (
        <div className="mt-3 rounded-[10px] border border-[#863846]/25 bg-[#F7ECEE]/50 p-3.5 text-sm">
          <p className="font-semibold text-[#863846]">Reviewer feedback · {revision.feedback.actorName}</p>
          <p className="mt-1 whitespace-pre-wrap wrap-anywhere text-[#162032]">{revision.feedback.reason}</p>
        </div>
      )}
      <div className="mt-4 flex flex-wrap items-center gap-3 text-sm font-semibold">
        <a
          href={previewPath(revision)}
          className="rounded-[10px] border border-[#CBD2DC] bg-white px-3.5 py-2 text-[#162032] transition hover:bg-[#F7F8FA]"
        >
          View private preview
        </a>
        {actionHref && actionLabel && (
          <Link
            href={actionHref}
            className="rounded-[10px] bg-[#1E3A5F] px-3.5 py-2 text-white transition hover:bg-[#152B47]"
          >
            {actionLabel}
          </Link>
        )}
      </div>
    </section>
  );
}
