import type { Prisma, PrismaClient } from "../../generated/prisma/client";
import { diffHomepageContent, normalizeHomepageContent, validateHomepageContent, type HomepageFieldDiff } from "../../features/homepage/content";
import { publishTransition, validatePublishDecision } from "../../features/homepage/revision";
import { revisionSnapshotSelect, toRevisionSnapshot, type RevisionSnapshot } from "./preview";

type PublishDatabase = Pick<Prisma.TransactionClient, "site" | "homepageRevision" | "homepageEvent" | "$queryRaw">;
export type PublishActor = { id: string; name: string };

export type ReleaseQueueData = {
  live: RevisionSnapshot | null;
  approved: RevisionSnapshot | null;
  diffs: HomepageFieldDiff[];
  stale: boolean;
  latestStatus: string | null;
  latestNumber: number | null;
};

export type PublishResult =
  | { kind: "published" | "alreadyPublished"; revisionId: string; version: number; actorName: string; publishedAt: string }
  | { kind: "invalid" | "forbidden" | "conflict"; message: string };

export type PublishStore = {
  publish(input: unknown, actor: PublishActor): Promise<PublishResult>;
};

export async function readReleaseQueue(
  database: Pick<Prisma.TransactionClient, "site" | "homepageRevision">,
  siteId = "main",
): Promise<ReleaseQueueData> {
  const [site, latest] = await Promise.all([
    database.site.findUnique({
      where: { id: siteId },
      select: { liveRevisionId: true, liveRevision: { select: revisionSnapshotSelect } },
    }),
    database.homepageRevision.findFirst({
      where: { siteId },
      orderBy: { number: "desc" },
      select: revisionSnapshotSelect,
    }),
  ]);
  const live = site?.liveRevision?.status === "PUBLISHED" ? toRevisionSnapshot(site.liveRevision) : null;
  const current = latest ? toRevisionSnapshot(latest) : null;
  const approved = current?.status === "APPROVED" ? current : null;
  const diffs = approved ? diffHomepageContent(approved.content, live?.content ?? null) : [];
  const stale = Boolean(approved && approved.baseRevisionId !== null && approved.baseRevisionId !== (site?.liveRevisionId ?? null));
  return {
    live,
    approved,
    diffs,
    stale,
    latestStatus: current?.status ?? null,
    latestNumber: current?.number ?? null,
  };
}

export async function publishHomepageRevision(
  database: PublishDatabase,
  value: unknown,
  actor: PublishActor,
  siteId = "main",
): Promise<PublishResult> {
  const input = validatePublishDecision(value);
  if (!input) return { kind: "invalid", message: "Confirm the exact approved revision before publishing." };

  await database.$queryRaw`SELECT id FROM "Site" WHERE id = ${siteId} FOR UPDATE`;
  const site = await database.site.findUnique({ where: { id: siteId }, select: { liveRevisionId: true } });
  if (!site) return { kind: "conflict", message: "The homepage site record is missing." };

  // Check operationId replay first for idempotent retries after lost responses.
  const existingByOp = await database.homepageEvent.findUnique({
    where: { operationId: input.operationId },
    select: { kind: true, revisionId: true, revisionVersion: true, actorName: true, createdAt: true },
  });
  if (existingByOp) {
    if (existingByOp.kind === "PUBLISHED" &&
        existingByOp.revisionId === input.revisionId &&
        existingByOp.revisionVersion === input.version) {
      return {
        kind: "alreadyPublished",
        revisionId: existingByOp.revisionId,
        version: existingByOp.revisionVersion,
        actorName: existingByOp.actorName,
        publishedAt: existingByOp.createdAt.toISOString(),
      };
    }
    return { kind: "conflict", message: "This release request has already been used for another revision." };
  }

  const current = await database.homepageRevision.findFirst({
    where: { siteId },
    orderBy: { number: "desc" },
    include: { liveFor: { select: { id: true } } },
  });
  if (!current || current.id !== input.revisionId || current.version !== input.version) {
    return { kind: "conflict", message: "This approval is out of date. Reload Approved releases before publishing." };
  }

  const transition = publishTransition(current.status);
  if (transition === "alreadyPublished" && site.liveRevisionId === current.id) {
    const publishedEvent = await database.homepageEvent.findUnique({
      where: { revisionId_kind: { revisionId: current.id, kind: "PUBLISHED" } },
    });
    if (!publishedEvent || publishedEvent.revisionVersion !== current.version) {
      return { kind: "conflict", message: "The publication record could not be verified." };
    }
    return {
      kind: "alreadyPublished",
      revisionId: current.id,
      version: current.version,
      actorName: publishedEvent.actorName,
      publishedAt: publishedEvent.createdAt.toISOString(),
    };
  }
  if (transition !== "publish" || current.liveFor) {
    return { kind: "conflict", message: "This revision is no longer approved for release." };
  }

  if (site.liveRevisionId !== input.expectedLiveRevisionId ||
      (current.baseRevisionId !== null && current.baseRevisionId !== site.liveRevisionId)) {
    return { kind: "conflict", message: "This approval is stale because the live homepage changed. Request a fresh review before publishing." };
  }

  const [approvedEvent, submittedEvent] = await Promise.all([
    database.homepageEvent.findUnique({
      where: { revisionId_kind: { revisionId: current.id, kind: "APPROVED" } },
      select: { revisionVersion: true },
    }),
    database.homepageEvent.findUnique({
      where: { revisionId_kind: { revisionId: current.id, kind: "SUBMITTED" } },
      select: { actorId: true },
    }),
  ]);
  if (!approvedEvent || approvedEvent.revisionVersion !== current.version) {
    return { kind: "conflict", message: "An approval record for this exact revision version is required before release." };
  }
  if (submittedEvent?.actorId && submittedEvent.actorId === actor.id) {
    return { kind: "forbidden", message: "You cannot publish your own submission." };
  }

  const content = normalizeHomepageContent(current.headline, current.content);
  if (!validateHomepageContent(content).valid) {
    return { kind: "invalid", message: "This revision contains invalid homepage content and cannot be published." };
  }

  const updatedRevision = await database.homepageRevision.updateMany({
    where: { id: current.id, siteId, status: "APPROVED", version: input.version, liveFor: null },
    data: { status: "PUBLISHED", updatedAt: current.updatedAt },
  });
  if (updatedRevision.count !== 1) {
    return { kind: "conflict", message: "The approved revision changed before release. Reload Approved releases." };
  }

  const updatedSite = await database.site.updateMany({
    where: { id: siteId, liveRevisionId: input.expectedLiveRevisionId },
    data: { liveRevisionId: current.id },
  });
  if (updatedSite.count !== 1) {
    throw new Error("The live homepage pointer changed during release.");
  }

  const event = await database.homepageEvent.create({
    data: {
      revisionId: current.id,
      revisionVersion: current.version,
      kind: "PUBLISHED",
      actorId: actor.id,
      actorName: actor.name,
      operationId: input.operationId,
    },
  });

  return {
    kind: "published",
    revisionId: current.id,
    version: current.version,
    actorName: event.actorName,
    publishedAt: event.createdAt.toISOString(),
  };
}

export function createPublishStore(database: PrismaClient, siteId = "main"): PublishStore {
  return {
    publish: (input, actor) => database.$transaction(transaction => publishHomepageRevision(transaction, input, actor, siteId)),
  };
}
