import type { HomepageFieldDiff } from "@/features/homepage/content";
import { staffMediaPath } from "@/features/media/photo";
import { StatusPill } from "./status-pill";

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
    <article className="rounded-2xl border border-[#E4E7EC] bg-white p-5 shadow-[0_2px_10px_rgba(15,34,61,0.03)]">
      <p className="text-xs font-semibold uppercase tracking-wide text-[#697586]">{sectionTitle}</p>
      <h3 className="mt-1 font-display text-base font-semibold text-[#162032]">{title}</h3>
      <div className="mt-3.5 grid gap-4 sm:grid-cols-2">
        <div className="rounded-[10px] border border-[#E4E7EC] bg-[#F7F8FA] p-4">
          <StatusPill label={liveLabel} tone="live" />
          {liveAssetId ? (
            <div className="mt-3 aspect-[16/9] overflow-hidden rounded-[8px] border border-[#E4E7EC] bg-white">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={staffMediaPath(liveAssetId)}
                alt={liveAlt || `Live ${title.toLowerCase()}`}
                className="h-full w-full object-cover"
              />
            </div>
          ) : (
            <p className="mt-3 text-sm text-[#697586]">Default placeholder</p>
          )}
        </div>
        <div className="rounded-[10px] border-[1.5px] border-[#1E3A5F] bg-white p-4">
          <StatusPill label={proposedLabel} tone="approved" />
          {proposedAssetId ? (
            <div className="mt-3 aspect-[16/9] overflow-hidden rounded-[8px] border border-[#E4E7EC] bg-[#F7F8FA]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={staffMediaPath(proposedAssetId)}
                alt={proposedAlt || `Proposed ${title.toLowerCase()}`}
                className="h-full w-full object-cover"
              />
            </div>
          ) : (
            <p className="mt-3 text-sm text-[#697586]">Default placeholder</p>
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
      <p className="rounded-xl border border-[#E4E7EC] bg-[#F7F8FA] p-4 text-sm text-[#697586]">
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
        <article
          key={diff.key}
          className="rounded-2xl border border-[#E4E7EC] bg-white p-5 shadow-[0_2px_10px_rgba(15,34,61,0.03)]"
        >
          <p className="text-xs font-semibold uppercase tracking-wide text-[#697586]">{diff.sectionTitle}</p>
          <h3 className="mt-1 font-display text-base font-semibold text-[#162032]">{diff.label}</h3>
          <div className="mt-3.5 grid gap-4 sm:grid-cols-2">
            <div className="rounded-[10px] border border-[#E4E7EC] bg-[#F7F8FA] p-4">
              <StatusPill label={liveLabel} tone="live" />
              <p className="mt-2.5 whitespace-pre-wrap wrap-anywhere text-sm text-[#4B5565]">
                {diff.before || "—"}
              </p>
            </div>
            <div className="rounded-[10px] border-[1.5px] border-[#1E3A5F] bg-white p-4">
              <StatusPill label={proposedLabel} tone="approved" />
              <p className="mt-2.5 whitespace-pre-wrap wrap-anywhere text-sm font-medium text-[#162032]">
                {diff.after}
              </p>
            </div>
          </div>
        </article>
      ))}
    </div>
  );
}
