import type { Prisma } from "../../generated/prisma/client";
import { normalizeHomepageContent, type HomepageContent } from "../../features/homepage/content";
import { isRevisionId, isRevisionVersion } from "../../features/homepage/revision";

type PreviewDatabase = Pick<Prisma.TransactionClient, "site" | "homepageRevision">;

export const revisionSnapshotSelect = {
  id: true,
  number: true,
  version: true,
  headline: true,
  content: true,
  welcomePhotoAssetId: true,
  photoAssetId: true,
  status: true,
  baseRevisionId: true,
  updatedAt: true,
  restoredFrom: { select: { number: true } },
  events: {
    orderBy: { createdAt: "desc" as const },
    select: { kind: true, actorName: true, createdAt: true, revisionVersion: true, note: true },
  },
} as const;

type RawRevision = {
  id: string;
  number: number;
  version: number;
  headline: string;
  content: unknown;
  welcomePhotoAssetId: string | null;
  photoAssetId: string | null;
  status: string;
  baseRevisionId: string | null;
  updatedAt: Date;
  restoredFrom: { number: number } | null;
  events: { kind: string; actorName: string; createdAt: Date; revisionVersion: number; note: string | null }[];
};

export type RevisionSnapshot = {
  id: string;
  number: number;
  version: number;
  headline: string;
  content: HomepageContent;
  welcomePhotoAssetId: string | null;
  photoAssetId: string | null;
  status: string;
  baseRevisionId: string | null;
  restoredFromNumber: number | null;
  savedAt: string;
  submission: { actorName: string; submittedAt: string } | null;
  feedback: { actorName: string; reason: string; createdAt: string } | null;
  restoration?: { actorName: string; reason: string; createdAt: string } | null;
  approval: { actorName: string; approvedAt: string } | null;
  publication: { actorName: string; publishedAt: string } | null;
};

const DEFAULT_RESTORE_NOTE_PATTERN = /^Restored from Revision \d+$/;

export function extractRevertReason(note: string | null | undefined): string | null {
  if (!note) return null;
  const trimmed = note.trim();
  if (!trimmed || DEFAULT_RESTORE_NOTE_PATTERN.test(trimmed)) return null;
  return trimmed;
}

export function toRevisionSnapshot(revision: RawRevision): RevisionSnapshot {
  const content = normalizeHomepageContent(revision.headline, revision.content);
  const submitted = revision.events.find(e => e.kind === "SUBMITTED" && e.revisionVersion === revision.version);
  const returned = revision.events.find(e => e.kind === "CHANGES_REQUESTED" && e.revisionVersion === revision.version);
  const restored = revision.events.find(e => e.kind === "RESTORED");
  const restoredReason = extractRevertReason(restored?.note);
  const approved = revision.events.find(e => e.kind === "APPROVED" && e.revisionVersion === revision.version);
  const published = revision.events.find(e => e.kind === "PUBLISHED" && e.revisionVersion === revision.version);

  return {
    id: revision.id,
    number: revision.number,
    version: revision.version,
    headline: content.headline,
    content,
    welcomePhotoAssetId: revision.welcomePhotoAssetId ?? null,
    photoAssetId: revision.photoAssetId ?? null,
    status: revision.status,
    baseRevisionId: revision.baseRevisionId,
    restoredFromNumber: revision.restoredFrom?.number ?? null,
    savedAt: revision.updatedAt.toISOString(),
    submission: submitted ? { actorName: submitted.actorName, submittedAt: submitted.createdAt.toISOString() } : null,
    feedback: returned ? { actorName: returned.actorName, reason: returned.note || "", createdAt: returned.createdAt.toISOString() } : null,
    restoration: restored && restoredReason
      ? { actorName: restored.actorName, reason: restoredReason, createdAt: restored.createdAt.toISOString() }
      : null,
    approval: approved ? { actorName: approved.actorName, approvedAt: approved.createdAt.toISOString() } : null,
    publication: published ? { actorName: published.actorName, publishedAt: published.createdAt.toISOString() } : null,
  };
}

export async function readCurrentHomepageRevision(database: PreviewDatabase, siteId = "main"): Promise<RevisionSnapshot | null> {
  const latest = await database.homepageRevision.findFirst({
    where: { siteId }, orderBy: { number: "desc" }, select: revisionSnapshotSelect,
  });
  return latest ? toRevisionSnapshot(latest) : null;
}

export async function readHomepagePreview(database: PreviewDatabase, revisionId: unknown, version: unknown, siteId = "main") {
  if (!isRevisionId(revisionId) || !isRevisionVersion(version)) return null;
  const revision = await database.homepageRevision.findFirst({
    where: { id: revisionId, siteId, version }, select: revisionSnapshotSelect,
  });
  if (!revision) return null;
  const site = await database.site.findUnique({
    where: { id: siteId },
    select: { name: true, liveRevision: { select: revisionSnapshotSelect } },
  });
  if (!site) return null;
  const current = await readCurrentHomepageRevision(database, siteId);
  if (current?.id === revision.id && current.version !== revision.version) return null;
  const selected = current?.id === revision.id ? current : toRevisionSnapshot(revision);
  return {
    name: site.name,
    revision: selected,
    live: site.liveRevision?.status === "PUBLISHED" ? toRevisionSnapshot(site.liveRevision) : null,
    canSubmit: selected.status === "DRAFT" && current?.id === revision.id && site.liveRevision?.id !== revision.id,
  };
}

export type HomepagePreview = NonNullable<Awaited<ReturnType<typeof readHomepagePreview>>>;
