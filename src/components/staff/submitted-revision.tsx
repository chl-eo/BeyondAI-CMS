import Link from "next/link";
import { previewPath, revisionStatusLabel } from "@/features/homepage/revision";
import type { RevisionSnapshot } from "@/server/homepage/preview";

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
    <section aria-label={label} className="border border-neutral-400 p-5">
      <h2 className="font-semibold">Revision {revision.number} · {statusLabel}</h2>
      {revision.status === "IN_REVIEW" && (
        <p className="mt-2 text-sm">This saved revision is locked for review. The public homepage is unchanged.</p>
      )}
      {revision.status === "APPROVED" && (
        <p className="mt-2 text-sm">This revision is approved and waiting in Approved releases. The public homepage is unchanged.</p>
      )}
      {revision.status === "CHANGES_REQUESTED" && (
        <p className="mt-2 text-sm">The reviewer returned this revision for changes. Start a revised draft to edit and resubmit.</p>
      )}
      {revision.submission && (
        <p className="mt-2 text-sm text-neutral-600">
          Submitted by {revision.submission.actorName} · {formatTime(revision.submission.submittedAt)}
        </p>
      )}
      {revision.approval && (
        <p className="mt-1 text-sm text-neutral-600">
          Approved by {revision.approval.actorName} · {formatTime(revision.approval.approvedAt)}
        </p>
      )}
      {revision.feedback && (
        <div className="mt-3 border-l-2 border-neutral-600 bg-neutral-100 p-3 text-sm">
          <p className="font-semibold">Reviewer feedback · {revision.feedback.actorName}</p>
          <p className="mt-1 whitespace-pre-wrap wrap-anywhere">{revision.feedback.reason}</p>
        </div>
      )}
      <div className="mt-4 flex flex-wrap gap-4 text-sm font-semibold">
        <a href={previewPath(revision)} className="underline">View private preview</a>
        {actionHref && actionLabel && (
          <Link href={actionHref} className="underline">{actionLabel}</Link>
        )}
      </div>
    </section>
  );
}
