import { previewPath } from "@/features/homepage/revision";
import type { readCurrentHomepageRevision } from "@/server/homepage/preview";

export function SubmittedRevision({ revision }: {
  revision: NonNullable<Awaited<ReturnType<typeof readCurrentHomepageRevision>>>;
}) {
  return (
    <section aria-label="Submitted homepage" className="border border-neutral-400 p-5">
      <h2 className="font-semibold">Revision {revision.number} · In review</h2>
      <p className="mt-2 text-sm">This saved revision is locked for review. The public homepage is unchanged.</p>
      {revision.submission && <p className="mt-2 text-sm text-neutral-600">Submitted by {revision.submission.actorName} · {new Date(revision.submission.submittedAt).toLocaleString("en-SG", { timeZone: "Asia/Singapore", dateStyle: "medium", timeStyle: "short" })} SGT</p>}
      <a href={previewPath(revision)} className="mt-4 inline-block text-sm font-semibold underline">View private preview</a>
    </section>
  );
}
