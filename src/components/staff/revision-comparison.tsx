import type { HomepageFieldDiff } from "@/features/homepage/content";

export function RevisionComparison({
  diffs,
  liveLabel,
  proposedLabel,
}: {
  diffs: HomepageFieldDiff[];
  liveLabel: string;
  proposedLabel: string;
}) {
  if (diffs.length === 0) {
    return (
      <p className="border border-neutral-300 p-4 text-sm text-neutral-600">
        No field changes compared with the current live homepage.
      </p>
    );
  }

  return (
    <div className="space-y-4">
      {diffs.map(diff => (
        <article key={diff.key} className="border border-neutral-300 p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-neutral-600">{diff.sectionTitle}</p>
          <h3 className="mt-1 font-semibold">{diff.label}</h3>
          <div className="mt-3 grid gap-4 sm:grid-cols-2">
            <div className="border border-neutral-200 bg-white p-3">
              <p className="text-xs font-semibold text-neutral-600">{liveLabel}</p>
              <p className="mt-1 whitespace-pre-wrap wrap-anywhere text-sm">{diff.before || "—"}</p>
            </div>
            <div className="border border-neutral-300 bg-neutral-100 p-3">
              <p className="text-xs font-semibold text-neutral-700">{proposedLabel}</p>
              <p className="mt-1 whitespace-pre-wrap wrap-anywhere text-sm">{diff.after}</p>
            </div>
          </div>
        </article>
      ))}
    </div>
  );
}
