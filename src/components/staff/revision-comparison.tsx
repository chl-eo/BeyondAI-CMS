import type { HomepageFieldDiff } from "@/features/homepage/content";
import { staffMediaPath } from "@/features/media/photo";

function PhotoDiffCard({
  sectionTitle,
  title,
  liveLabel,
  proposedLabel,
  liveAssetId,
  proposedAssetId,
  liveAlt,
  proposedAlt,
}: {
  sectionTitle: string;
  title: string;
  liveLabel: string;
  proposedLabel: string;
  liveAssetId: string | null;
  proposedAssetId: string | null;
  liveAlt?: string;
  proposedAlt?: string;
}) {
  return (
    <article className="border border-neutral-300 p-4">
      <p className="text-xs font-semibold uppercase tracking-wide text-neutral-600">{sectionTitle}</p>
      <h3 className="mt-1 font-semibold">{title}</h3>
      <div className="mt-3 grid gap-4 sm:grid-cols-2">
        <div className="border border-neutral-200 bg-white p-3">
          <p className="text-xs font-semibold text-neutral-600">{liveLabel}</p>
          {liveAssetId ? (
            <div className="mt-2 aspect-[16/9] overflow-hidden bg-neutral-200">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={staffMediaPath(liveAssetId)} alt={liveAlt || `Live ${title.toLowerCase()}`} className="h-full w-full object-cover" />
            </div>
          ) : (
            <p className="mt-2 text-sm text-neutral-600">Default placeholder</p>
          )}
        </div>
        <div className="border border-neutral-300 bg-neutral-100 p-3">
          <p className="text-xs font-semibold text-neutral-700">{proposedLabel}</p>
          {proposedAssetId ? (
            <div className="mt-2 aspect-[16/9] overflow-hidden bg-neutral-200">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={staffMediaPath(proposedAssetId)} alt={proposedAlt || `Proposed ${title.toLowerCase()}`} className="h-full w-full object-cover" />
            </div>
          ) : (
            <p className="mt-2 text-sm text-neutral-600">Default placeholder</p>
          )}
        </div>
      </div>
    </article>
  );
}

export function RevisionComparison({
  diffs,
  liveLabel,
  proposedLabel,
  liveWelcomePhotoAssetId,
  proposedWelcomePhotoAssetId,
  liveWelcomeAlt,
  proposedWelcomeAlt,
  livePhotoAssetId,
  proposedPhotoAssetId,
  liveAlt,
  proposedAlt,
}: {
  diffs: HomepageFieldDiff[];
  liveLabel: string;
  proposedLabel: string;
  liveWelcomePhotoAssetId?: string | null;
  proposedWelcomePhotoAssetId?: string | null;
  liveWelcomeAlt?: string;
  proposedWelcomeAlt?: string;
  livePhotoAssetId?: string | null;
  proposedPhotoAssetId?: string | null;
  liveAlt?: string;
  proposedAlt?: string;
}) {
  const welcomePhotoChanged = (liveWelcomePhotoAssetId ?? null) !== (proposedWelcomePhotoAssetId ?? null);
  const campusPhotoChanged = (livePhotoAssetId ?? null) !== (proposedPhotoAssetId ?? null);

  if (diffs.length === 0 && !welcomePhotoChanged && !campusPhotoChanged) {
    return (
      <p className="border border-neutral-300 p-4 text-sm text-neutral-600">
        No field changes compared with the current live homepage.
      </p>
    );
  }

  return (
    <div className="space-y-4">
      {welcomePhotoChanged && (
        <PhotoDiffCard
          sectionTitle="Welcome"
          title="Welcome photo"
          liveLabel={liveLabel}
          proposedLabel={proposedLabel}
          liveAssetId={liveWelcomePhotoAssetId ?? null}
          proposedAssetId={proposedWelcomePhotoAssetId ?? null}
          liveAlt={liveWelcomeAlt}
          proposedAlt={proposedWelcomeAlt}
        />
      )}
      {campusPhotoChanged && (
        <PhotoDiffCard
          sectionTitle="Campus life"
          title="Campus life photo"
          liveLabel={liveLabel}
          proposedLabel={proposedLabel}
          liveAssetId={livePhotoAssetId ?? null}
          proposedAssetId={proposedPhotoAssetId ?? null}
          liveAlt={liveAlt}
          proposedAlt={proposedAlt}
        />
      )}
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
