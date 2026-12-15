import type { Prisma } from "../../generated/prisma/client";
import { isRevisionId, isRevisionVersion } from "../../features/homepage/revision";

type PreviewDatabase = Pick<Prisma.TransactionClient, "site" | "homepageRevision">;

const revisionFields = {
  id: true, number: true, version: true, headline: true, status: true, updatedAt: true,
  events: { where: { kind: "SUBMITTED" }, select: { actorName: true, createdAt: true, revisionVersion: true } },
} as const;

function snapshot(revision: {
  id: string; number: number; version: number; headline: string; status: string; updatedAt: Date;
  events: { actorName: string; createdAt: Date; revisionVersion: number }[];
}) {
  const event = revision.events.find(event => event.revisionVersion === revision.version);
  return {
    id: revision.id, number: revision.number, version: revision.version,
    headline: revision.headline, status: revision.status, savedAt: revision.updatedAt.toISOString(),
    submission: event ? { actorName: event.actorName, submittedAt: event.createdAt.toISOString() } : null,
  };
}

export async function readCurrentHomepageRevision(database: PreviewDatabase, siteId = "main") {
  const latest = await database.homepageRevision.findFirst({
    where: { siteId }, orderBy: { number: "desc" }, select: revisionFields,
  });
  return latest ? snapshot(latest) : null;
}

export async function readHomepagePreview(database: PreviewDatabase, revisionId: unknown, version: unknown, siteId = "main") {
  if (!isRevisionId(revisionId) || !isRevisionVersion(version)) return null;
  const revision = await database.homepageRevision.findFirst({
    where: { id: revisionId, siteId, version }, select: revisionFields,
  });
  if (!revision) return null;
  const site = await database.site.findUnique({
    where: { id: siteId },
    select: { name: true, liveRevision: { select: revisionFields } },
  });
  if (!site) return null;
  const current = await readCurrentHomepageRevision(database, siteId);
  if (current?.id === revision.id && current.version !== revision.version) return null;
  const selected = current?.id === revision.id ? current : snapshot(revision);
  return {
    name: site.name, revision: selected,
    live: site.liveRevision?.status === "PUBLISHED" ? snapshot(site.liveRevision) : null,
    canSubmit: selected.status === "DRAFT" && current?.id === revision.id && site.liveRevision?.id !== revision.id,
  };
}

export type HomepagePreview = NonNullable<Awaited<ReturnType<typeof readHomepagePreview>>>;
