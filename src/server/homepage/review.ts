import type { Prisma, PrismaClient } from "../../generated/prisma/client";
import { diffHomepageContent, type HomepageFieldDiff } from "../../features/homepage/content";
import { reviewTransition, validateReviewDecision } from "../../features/homepage/revision";
import { revisionSnapshotSelect, toRevisionSnapshot, type RevisionSnapshot } from "./preview";

type ReviewDatabase = Pick<Prisma.TransactionClient, "site" | "homepageRevision" | "homepageEvent" | "$queryRaw">;
export type ReviewActor = { id: string; name: string };

export type ReviewQueueData = {
  live: RevisionSnapshot | null;
  pending: RevisionSnapshot | null;
  diffs: HomepageFieldDiff[];
  stale: boolean;
  latestStatus: string | null;
  latestNumber: number | null;
};

export type ReviewDecisionResult =
  | { kind: "approved" | "alreadyApproved"; revisionId: string; version: number; actorName: string; decidedAt: string }
  | { kind: "returned" | "alreadyReturned"; revisionId: string; version: number; actorName: string; reason: string; decidedAt: string }
  | { kind: "invalid"; message: string; field?: "reason" }
  | { kind: "forbidden" | "conflict"; message: string };

export type ReviewStore = {
  decide(input: unknown, actor: ReviewActor): Promise<ReviewDecisionResult>;
};

export async function readReviewQueue(
  database: Pick<Prisma.TransactionClient, "site" | "homepageRevision">,
  siteId = "main",
): Promise<ReviewQueueData> {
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
  const pending = current?.status === "IN_REVIEW" ? current : null;
  const diffs = pending ? diffHomepageContent(pending.content, live?.content ?? null) : [];
  const stale = Boolean(pending && pending.baseRevisionId !== null && pending.baseRevisionId !== (site?.liveRevisionId ?? null));
  return {
    live,
    pending,
    diffs,
    stale,
    latestStatus: current?.status ?? null,
    latestNumber: current?.number ?? null,
  };
}

export async function reviewHomepageRevision(
  database: ReviewDatabase,
  value: unknown,
  actor: ReviewActor,
  siteId = "main",
): Promise<ReviewDecisionResult> {
  const parsed = validateReviewDecision(value);
  if (!parsed.valid) return { kind: "invalid", message: parsed.message, field: parsed.field };
  const input = parsed.input;

  await database.$queryRaw`SELECT id FROM "Site" WHERE id = ${siteId} FOR UPDATE`;
  const site = await database.site.findUnique({ where: { id: siteId }, select: { liveRevisionId: true } });
  if (!site) return { kind: "conflict", message: "The homepage site record is missing." };

  const current = await database.homepageRevision.findFirst({
    where: { siteId },
    orderBy: { number: "desc" },
    include: { liveFor: { select: { id: true } } },
  });
  if (!current || current.id !== input.revisionId || current.version !== input.version || current.liveFor) {
    return { kind: "conflict", message: "This revision is no longer awaiting review. Reload the review queue." };
  }

  const transition = reviewTransition(current.status, input.decision);
  if (transition === "blocked") {
    return { kind: "conflict", message: "This revision is no longer awaiting review. Reload the review queue." };
  }

  if (transition === "alreadyApproved") {
    const event = await database.homepageEvent.findUnique({
      where: { revisionId_kind: { revisionId: current.id, kind: "APPROVED" } },
    });
    if (!event || event.revisionVersion !== current.version) {
      return { kind: "conflict", message: "The approval record could not be verified." };
    }
    return { kind: "alreadyApproved", revisionId: current.id, version: current.version, actorName: event.actorName, decidedAt: event.createdAt.toISOString() };
  }

  if (transition === "alreadyReturned") {
    const event = await database.homepageEvent.findUnique({
      where: { revisionId_kind: { revisionId: current.id, kind: "CHANGES_REQUESTED" } },
    });
    if (!event || event.revisionVersion !== current.version) {
      return { kind: "conflict", message: "The change-request record could not be verified." };
    }
    return {
      kind: "alreadyReturned",
      revisionId: current.id,
      version: current.version,
      actorName: event.actorName,
      reason: event.note || "",
      decidedAt: event.createdAt.toISOString(),
    };
  }

  if (site.liveRevisionId !== input.expectedLiveRevisionId ||
      (current.baseRevisionId !== null && current.baseRevisionId !== site.liveRevisionId)) {
    return { kind: "conflict", message: "The live homepage changed since this revision was submitted. Reload the queue before deciding." };
  }

  const submittedEvent = await database.homepageEvent.findUnique({
    where: { revisionId_kind: { revisionId: current.id, kind: "SUBMITTED" } },
    select: { actorId: true, revisionVersion: true },
  });
  if (!submittedEvent || submittedEvent.revisionVersion !== current.version) {
    return { kind: "conflict", message: "The submission record for this revision could not be verified." };
  }
  if (submittedEvent.actorId && submittedEvent.actorId === actor.id) {
    return { kind: "forbidden", message: "You cannot review or approve your own submission." };
  }

  const nextStatus = input.decision === "approve" ? "APPROVED" : "CHANGES_REQUESTED";
  const updated = await database.homepageRevision.updateMany({
    where: { id: current.id, siteId, status: "IN_REVIEW", version: input.version, liveFor: null },
    data: { status: nextStatus, updatedAt: current.updatedAt },
  });
  if (updated.count !== 1) {
    return { kind: "conflict", message: "The revision changed while recording your decision. Reload the queue." };
  }

  const event = await database.homepageEvent.create({
    data: {
      revisionId: current.id,
      revisionVersion: current.version,
      kind: nextStatus,
      actorId: actor.id,
      actorName: actor.name,
      note: input.reason,
    },
  });

  if (nextStatus === "APPROVED") {
    return { kind: "approved", revisionId: current.id, version: current.version, actorName: event.actorName, decidedAt: event.createdAt.toISOString() };
  }
  return {
    kind: "returned",
    revisionId: current.id,
    version: current.version,
    actorName: event.actorName,
    reason: event.note || "",
    decidedAt: event.createdAt.toISOString(),
  };
}

export function createReviewStore(database: PrismaClient, siteId = "main"): ReviewStore {
  return {
    decide: (input, actor) => database.$transaction(transaction => reviewHomepageRevision(transaction, input, actor, siteId)),
  };
}
