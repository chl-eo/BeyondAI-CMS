import type { Prisma, PrismaClient } from "../../generated/prisma/client";
import { extractAnnouncementMediaIds } from "../../features/announcements/rich-text";
import {
  MAX_ACTIVE_ANNOUNCEMENTS,
  PUBLIC_ANNOUNCEMENT_LIMIT,
  selectPublicAnnouncements,
  validateAnnouncementContent,
  validateAnnouncementPublish,
  validateAnnouncementRevert,
  validateAnnouncementReview,
  validateAnnouncementStartDraft,
  validateAnnouncementSubmit,
  validateAnnouncementWithdraw,
  validateCreateAnnouncementInput,
  validateSaveAnnouncementDraft,
} from "../../features/announcements/rules";
import {
  isRevisionId,
  MAX_REVERT_VERSIONS_BACK,
  publishTransition,
  reviewTransition,
  selectRevertibleRevisionIds,
  selectRevertTargetMap,
  submissionTransition,
} from "../../features/homepage/revision";

type AnnouncementDatabase = Pick<Prisma.TransactionClient, "site" | "announcement" | "announcementRevision" | "announcementEvent" | "$queryRaw"> & {
  mediaAsset?: Pick<Prisma.TransactionClient["mediaAsset"], "count">;
};
export type AnnouncementActor = { id: string; name: string };

export type PublicAnnouncement = {
  id: string;
  title: string;
  summary: string;
  fullContent: string;
  publishedAt: string;
};

export type StaffAnnouncementRevision = {
  id: string;
  number: number;
  status: string;
  title: string;
  summary: string;
  fullContent: string;
  version: number;
  baseRevisionId: string | null;
  updatedAt: string;
  submission: { actorName: string; createdAt: string } | null;
  feedback: { actorName: string; reason: string; createdAt: string } | null;
  approval: { actorName: string; createdAt: string } | null;
  withdrawal: { actorName: string; reason: string; createdAt: string } | null;
  revertNote: { actorName: string; reason: string; createdAt: string } | null;
};

export type StaffAnnouncementItem = {
  id: string;
  liveRevisionId: string | null;
  publishedAt: string | null;
  withdrawnAt: string | null;
  isOnHomepage: boolean;
  live: StaffAnnouncementRevision | null;
  latest: StaffAnnouncementRevision;
  lastWithdrawal: { actorName: string; reason: string; createdAt: string } | null;
};

const revisionSelect = {
  id: true,
  number: true,
  status: true,
  title: true,
  summary: true,
  fullContent: true,
  version: true,
  baseRevisionId: true,
  updatedAt: true,
  events: {
    orderBy: { createdAt: "desc" as const },
    select: { kind: true, actorName: true, note: true, revisionVersion: true, createdAt: true },
  },
} as const;

type RawAnnouncementRevision = {
  id: string;
  number: number;
  status: string;
  title: string;
  summary: string;
  fullContent: string;
  version: number;
  baseRevisionId: string | null;
  updatedAt: Date;
  events: { kind: string; actorName: string; note: string | null; revisionVersion: number; createdAt: Date }[];
};

function mapRevision(raw: RawAnnouncementRevision): StaffAnnouncementRevision {
  const submitted = raw.events.find(e => e.kind === "SUBMITTED" && e.revisionVersion === raw.version);
  const feedback = raw.events.find(e => e.kind === "CHANGES_REQUESTED" && e.revisionVersion === raw.version);
  const approval = raw.events.find(e => e.kind === "APPROVED" && e.revisionVersion === raw.version);
  const withdrawal = raw.events.find(e => e.kind === "WITHDRAWN" && e.revisionVersion === raw.version);
  const createdEvent = raw.events.find(e => e.kind === "CREATED");
  const isRevertNote = Boolean(createdEvent?.note?.startsWith("Reverted to Revision "));
  return {
    id: raw.id,
    number: raw.number,
    status: raw.status,
    title: raw.title,
    summary: raw.summary,
    fullContent: raw.fullContent,
    version: raw.version,
    baseRevisionId: raw.baseRevisionId,
    updatedAt: raw.updatedAt.toISOString(),
    submission: submitted ? { actorName: submitted.actorName, createdAt: submitted.createdAt.toISOString() } : null,
    feedback: feedback ? { actorName: feedback.actorName, reason: feedback.note || "", createdAt: feedback.createdAt.toISOString() } : null,
    approval: approval ? { actorName: approval.actorName, createdAt: approval.createdAt.toISOString() } : null,
    withdrawal: withdrawal ? { actorName: withdrawal.actorName, reason: withdrawal.note || "", createdAt: withdrawal.createdAt.toISOString() } : null,
    revertNote: createdEvent && isRevertNote && createdEvent.note
      ? { actorName: createdEvent.actorName, reason: createdEvent.note, createdAt: createdEvent.createdAt.toISOString() }
      : null,
  };
}

export async function readPublicAnnouncements(
  database: Pick<Prisma.TransactionClient, "announcement">,
  siteId = "main",
): Promise<PublicAnnouncement[]> {
  const rows = await database.announcement.findMany({
    where: {
      siteId,
      withdrawnAt: null,
      publishedAt: { not: null },
      liveRevision: { status: "PUBLISHED" },
    },
    orderBy: [{ publishedAt: "desc" }, { id: "desc" }],
    take: PUBLIC_ANNOUNCEMENT_LIMIT,
    select: {
      id: true,
      publishedAt: true,
      withdrawnAt: true,
      liveRevision: { select: { status: true, title: true, summary: true, fullContent: true } },
    },
  });

  const selected = selectPublicAnnouncements(
    rows
      .filter(row => row.liveRevision && row.publishedAt)
      .map(row => ({
        id: row.id,
        title: row.liveRevision!.title,
        summary: row.liveRevision!.summary,
        fullContent: row.liveRevision!.fullContent,
        status: row.liveRevision!.status,
        publishedAt: row.publishedAt!.toISOString(),
        withdrawnAt: row.withdrawnAt ? row.withdrawnAt.toISOString() : null,
      })),
  );

  return selected.map(item => ({
    id: item.id,
    title: item.title,
    summary: item.summary,
    fullContent: item.fullContent,
    publishedAt: item.publishedAt,
  }));
}

export async function readPublicAnnouncementById(
  database: Pick<Prisma.TransactionClient, "announcement">,
  announcementId: unknown,
  siteId = "main",
): Promise<PublicAnnouncement | null> {
  if (!isRevisionId(announcementId)) return null;
  const row = await database.announcement.findFirst({
    where: { id: announcementId, siteId, withdrawnAt: null, publishedAt: { not: null } },
    select: {
      id: true,
      publishedAt: true,
      liveRevision: { select: { status: true, title: true, summary: true, fullContent: true } },
    },
  });
  if (!row || !row.publishedAt || row.liveRevision?.status !== "PUBLISHED") return null;
  return {
    id: row.id,
    title: row.liveRevision.title,
    summary: row.liveRevision.summary,
    fullContent: row.liveRevision.fullContent,
    publishedAt: row.publishedAt.toISOString(),
  };
}

export async function readStaffAnnouncements(
  database: Pick<Prisma.TransactionClient, "announcement">,
  siteId = "main",
): Promise<StaffAnnouncementItem[]> {
  const rows = await database.announcement.findMany({
    where: { siteId },
    orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
    select: {
      id: true,
      liveRevisionId: true,
      publishedAt: true,
      withdrawnAt: true,
      liveRevision: { select: revisionSelect },
      revisions: {
        orderBy: { number: "desc" },
        select: revisionSelect,
      },
    },
  });

  const homepageIds = new Set(
    selectPublicAnnouncements(
      rows
        .filter(row => row.liveRevision?.status === "PUBLISHED" && row.publishedAt && !row.withdrawnAt)
        .map(row => ({
          id: row.id,
          title: row.liveRevision!.title,
          summary: row.liveRevision!.summary,
          status: row.liveRevision!.status,
          publishedAt: row.publishedAt!.toISOString(),
          withdrawnAt: null,
        })),
    ).map(item => item.id),
  );

  const items: StaffAnnouncementItem[] = [];
  for (const row of rows) {
    if (!row.revisions.length) continue;
    const mappedRevisions = row.revisions.map(mapRevision);
    const lastWithdrawal = mappedRevisions.find(rev => rev.withdrawal)?.withdrawal ?? null;
    items.push({
      id: row.id,
      liveRevisionId: row.liveRevision?.status === "PUBLISHED" ? row.liveRevision.id : null,
      publishedAt: row.publishedAt ? row.publishedAt.toISOString() : null,
      withdrawnAt: row.withdrawnAt ? row.withdrawnAt.toISOString() : null,
      isOnHomepage: homepageIds.has(row.id),
      live: row.liveRevision?.status === "PUBLISHED" ? mapRevision(row.liveRevision) : null,
      latest: mappedRevisions[0],
      lastWithdrawal,
    });
  }
  return items;
}

export type AnnouncementMutationResult =
  | { kind: "created" | "saved" | "submitted" | "alreadySubmitted" | "approved" | "alreadyApproved" | "returned" | "alreadyReturned" | "published" | "alreadyPublished" | "withdrawn"; announcementId: string; revisionId: string; version: number }
  | { kind: "invalid"; message: string; field?: "title" | "summary" | "fullContent" | "reason" }
  | { kind: "forbidden" | "conflict"; message: string; code?: "MAX_ACTIVE_ANNOUNCEMENTS" };

async function countActiveLiveAnnouncements(
  database: Pick<Prisma.TransactionClient, "announcement">,
  siteId: string,
) {
  return database.announcement.count({
    where: {
      siteId,
      withdrawnAt: null,
      liveRevisionId: { not: null },
      liveRevision: { status: "PUBLISHED" },
    },
  });
}

async function verifyFullContentMediaAssets(
  database: AnnouncementDatabase,
  fullContent: string,
  siteId: string,
) {
  const mediaIds = extractAnnouncementMediaIds(fullContent);
  if (mediaIds.length === 0 || !database.mediaAsset) return true;
  const count = await database.mediaAsset.count({
    where: { siteId, id: { in: mediaIds } },
  });
  return count === mediaIds.length;
}

export async function createAnnouncementDraft(
  database: AnnouncementDatabase,
  value: unknown,
  siteId = "main",
  actor?: AnnouncementActor,
): Promise<AnnouncementMutationResult> {
  const parsed = validateCreateAnnouncementInput(value);
  if (!parsed.valid) return { kind: "invalid", message: parsed.message, field: parsed.field };

  await database.$queryRaw`SELECT id FROM "Site" WHERE id = ${siteId} FOR UPDATE`;
  const activeCount = await countActiveLiveAnnouncements(database, siteId);
  if (activeCount >= MAX_ACTIVE_ANNOUNCEMENTS) {
    return {
      kind: "conflict",
      code: "MAX_ACTIVE_ANNOUNCEMENTS",
      message: `There are already ${MAX_ACTIVE_ANNOUNCEMENTS} running announcements. Withdraw one live announcement before adding another.`,
    };
  }

  const assetsValid = await verifyFullContentMediaAssets(database, parsed.input.fullContent, siteId);
  if (!assetsValid) {
    return {
      kind: "invalid",
      field: "fullContent",
      message: "One or more uploaded images in full information could not be found. Re-upload the image and try again.",
    };
  }

  const announcement = await database.announcement.create({
    data: {
      siteId,
      revisions: {
        create: {
          number: 1,
          status: "DRAFT",
          title: parsed.input.title,
          summary: parsed.input.summary,
          fullContent: parsed.input.fullContent,
          version: 1,
        },
      },
    },
    select: { id: true, revisions: { select: { id: true, version: true }, take: 1 } },
  });
  const rev = announcement.revisions[0];
  if (actor) {
    await database.announcementEvent.create({
      data: {
        revisionId: rev.id,
        revisionVersion: rev.version,
        kind: "CREATED",
        actorId: actor.id,
        actorName: actor.name,
        note: "Draft created",
      },
    });
  }
  return { kind: "created", announcementId: announcement.id, revisionId: rev.id, version: rev.version };
}

export async function saveAnnouncementDraft(
  database: AnnouncementDatabase,
  value: unknown,
  siteId = "main",
): Promise<AnnouncementMutationResult> {
  const parsed = validateSaveAnnouncementDraft(value);
  if (!parsed.valid) return { kind: "invalid", message: parsed.message, field: parsed.field };
  const input = parsed.input;

  const assetsValid = await verifyFullContentMediaAssets(database, input.fullContent, siteId);
  if (!assetsValid) {
    return {
      kind: "invalid",
      field: "fullContent",
      message: "One or more uploaded images in full information could not be found. Re-upload the image and try again.",
    };
  }

  await database.$queryRaw`SELECT id FROM "Site" WHERE id = ${siteId} FOR UPDATE`;
  const locked = await database.$queryRaw<{ id: string }[]>`SELECT id FROM "Announcement" WHERE id = ${input.announcementId} AND "siteId" = ${siteId} FOR UPDATE`;
  if (locked.length === 0) return { kind: "conflict", message: "Announcement not found." };

  const latest = await database.announcementRevision.findFirst({
    where: { announcementId: input.announcementId },
    orderBy: { number: "desc" },
    include: { liveFor: { select: { id: true } } },
  });
  if (!latest || latest.id !== input.revisionId || latest.version !== input.version || latest.status !== "DRAFT" || latest.liveFor) {
    return { kind: "conflict", message: "This announcement draft changed. Reload and try again." };
  }

  const updated = await database.announcementRevision.updateMany({
    where: { id: latest.id, announcementId: input.announcementId, status: "DRAFT", version: input.version, liveFor: null },
    data: { title: input.title, summary: input.summary, fullContent: input.fullContent, version: { increment: 1 } },
  });
  if (updated.count !== 1) return { kind: "conflict", message: "This announcement draft changed. Reload and try again." };
  await database.announcement.update({ where: { id: input.announcementId }, data: { updatedAt: new Date() } });
  return { kind: "saved", announcementId: input.announcementId, revisionId: latest.id, version: input.version + 1 };
}

export async function startAnnouncementDraft(
  database: AnnouncementDatabase,
  value: unknown,
  actor: AnnouncementActor,
  siteId = "main",
): Promise<AnnouncementMutationResult> {
  const input = validateAnnouncementStartDraft(value);
  if (!input) return { kind: "invalid", message: "Confirm starting a new announcement draft." };

  await database.$queryRaw`SELECT id FROM "Site" WHERE id = ${siteId} FOR UPDATE`;
  const locked = await database.$queryRaw<{ id: string }[]>`SELECT id FROM "Announcement" WHERE id = ${input.announcementId} AND "siteId" = ${siteId} FOR UPDATE`;
  if (locked.length === 0) return { kind: "conflict", message: "Announcement not found." };

  const announcement = await database.announcement.findUnique({
    where: { id: input.announcementId },
    select: { liveRevisionId: true },
  });
  const latest = await database.announcementRevision.findFirst({
    where: { announcementId: input.announcementId },
    orderBy: { number: "desc" },
  });
  if (!announcement || !latest) return { kind: "conflict", message: "Announcement not found." };

  if (latest.status === "DRAFT") {
    return { kind: "saved", announcementId: input.announcementId, revisionId: latest.id, version: latest.version };
  }

  if (latest.status === "IN_REVIEW" || latest.status === "APPROVED") {
    if (!input.replacePending) {
      return { kind: "conflict", message: "Confirm replacing the pending notice review or approval before editing." };
    }
    const replaced = await database.announcementRevision.updateMany({
      where: { id: latest.id, announcementId: input.announcementId, status: latest.status, version: latest.version },
      data: { status: "REPLACED", updatedAt: latest.updatedAt },
    });
    if (replaced.count !== 1) return { kind: "conflict", message: "The notice changed. Reload and try again." };
    await database.announcementEvent.create({
      data: {
        revisionId: latest.id,
        revisionVersion: latest.version,
        kind: "REPLACED",
        actorId: actor.id,
        actorName: actor.name,
        note: `Replaced by draft Revision ${latest.number + 1}`,
      },
    });
  }

  const created = await database.announcementRevision.create({
    data: {
      announcementId: input.announcementId,
      number: latest.number + 1,
      status: "DRAFT",
      title: latest.title,
      summary: latest.summary,
      fullContent: latest.fullContent,
      version: 1,
      baseRevisionId: announcement.liveRevisionId,
    },
  });
  await database.announcementEvent.create({
    data: {
      revisionId: created.id,
      revisionVersion: created.version,
      kind: "CREATED",
      actorId: actor.id,
      actorName: actor.name,
      note: `New draft started from Revision ${latest.number}`,
    },
  });
  await database.announcement.update({ where: { id: input.announcementId }, data: { updatedAt: new Date() } });
  return { kind: "created", announcementId: input.announcementId, revisionId: created.id, version: created.version };
}

export async function submitAnnouncementRevision(
  database: AnnouncementDatabase,
  value: unknown,
  actor: AnnouncementActor,
  siteId = "main",
): Promise<AnnouncementMutationResult> {
  const input = validateAnnouncementSubmit(value);
  if (!input) return { kind: "invalid", message: "Confirm submitting this announcement revision." };

  await database.$queryRaw`SELECT id FROM "Site" WHERE id = ${siteId} FOR UPDATE`;
  const locked = await database.$queryRaw<{ id: string }[]>`SELECT id FROM "Announcement" WHERE id = ${input.announcementId} AND "siteId" = ${siteId} FOR UPDATE`;
  if (locked.length === 0) return { kind: "conflict", message: "Announcement not found." };

  const announcement = await database.announcement.findUnique({ where: { id: input.announcementId }, select: { liveRevisionId: true } });
  const latest = await database.announcementRevision.findFirst({
    where: { announcementId: input.announcementId },
    orderBy: { number: "desc" },
    include: { liveFor: { select: { id: true } } },
  });
  if (!announcement || !latest || latest.id !== input.revisionId || latest.version !== input.version || latest.liveFor) {
    return { kind: "conflict", message: "This notice draft is out of date. Reload announcements and try again." };
  }
  const transition = submissionTransition(latest.status);
  if (transition === "blocked") return { kind: "conflict", message: "This notice revision cannot be submitted." };
  if (transition === "alreadySubmitted") {
    const event = await database.announcementEvent.findUnique({ where: { revisionId_kind: { revisionId: latest.id, kind: "SUBMITTED" } } });
    if (!event || event.revisionVersion !== latest.version) return { kind: "conflict", message: "Submission record missing." };
    return { kind: "alreadySubmitted", announcementId: input.announcementId, revisionId: latest.id, version: latest.version };
  }
  const checked = validateAnnouncementContent(latest.title, latest.summary, latest.fullContent);
  if (!checked.valid) return { kind: "invalid", message: checked.message, field: checked.field };

  const updated = await database.announcementRevision.updateMany({
    where: { id: latest.id, announcementId: input.announcementId, status: "DRAFT", version: input.version, liveFor: null },
    data: { status: "IN_REVIEW", baseRevisionId: announcement.liveRevisionId, updatedAt: latest.updatedAt },
  });
  if (updated.count !== 1) return { kind: "conflict", message: "The notice draft changed before submission." };
  await database.announcementEvent.create({
    data: {
      revisionId: latest.id,
      revisionVersion: latest.version,
      kind: "SUBMITTED",
      actorId: actor.id,
      actorName: actor.name,
    },
  });
  await database.announcement.update({ where: { id: input.announcementId }, data: { updatedAt: new Date() } });
  return { kind: "submitted", announcementId: input.announcementId, revisionId: latest.id, version: latest.version };
}

export async function reviewAnnouncementRevision(
  database: AnnouncementDatabase,
  value: unknown,
  actor: AnnouncementActor,
  siteId = "main",
): Promise<AnnouncementMutationResult> {
  const parsed = validateAnnouncementReview(value);
  if (!parsed.valid) return { kind: "invalid", message: parsed.message, field: parsed.field };
  const input = parsed.input;

  await database.$queryRaw`SELECT id FROM "Site" WHERE id = ${siteId} FOR UPDATE`;
  const locked = await database.$queryRaw<{ id: string }[]>`SELECT id FROM "Announcement" WHERE id = ${input.announcementId} AND "siteId" = ${siteId} FOR UPDATE`;
  if (locked.length === 0) return { kind: "conflict", message: "Announcement not found." };

  const announcement = await database.announcement.findUnique({ where: { id: input.announcementId }, select: { liveRevisionId: true } });
  const latest = await database.announcementRevision.findFirst({
    where: { announcementId: input.announcementId },
    orderBy: { number: "desc" },
    include: { liveFor: { select: { id: true } } },
  });
  if (!announcement || !latest || latest.id !== input.revisionId || latest.version !== input.version || latest.liveFor) {
    return { kind: "conflict", message: "This notice revision is no longer awaiting review." };
  }

  const transition = reviewTransition(latest.status, input.decision);
  if (transition === "blocked") return { kind: "conflict", message: "This notice revision is no longer awaiting review." };
  if (transition === "alreadyApproved") return { kind: "alreadyApproved", announcementId: input.announcementId, revisionId: latest.id, version: latest.version };
  if (transition === "alreadyReturned") return { kind: "alreadyReturned", announcementId: input.announcementId, revisionId: latest.id, version: latest.version };

  if (announcement.liveRevisionId !== input.expectedLiveRevisionId ||
      (latest.baseRevisionId !== null && latest.baseRevisionId !== announcement.liveRevisionId)) {
    return { kind: "conflict", message: "The live notice changed since submission. Reload and review again." };
  }

  const submitted = await database.announcementEvent.findUnique({
    where: { revisionId_kind: { revisionId: latest.id, kind: "SUBMITTED" } },
    select: { actorId: true, revisionVersion: true },
  });
  if (!submitted || submitted.revisionVersion !== latest.version) {
    return { kind: "conflict", message: "The notice submission record could not be verified." };
  }
  if (submitted.actorId && submitted.actorId === actor.id) {
    return { kind: "forbidden", message: "You cannot review or approve your own notice submission." };
  }

  const nextStatus = input.decision === "approve" ? "APPROVED" : "CHANGES_REQUESTED";
  const updated = await database.announcementRevision.updateMany({
    where: { id: latest.id, announcementId: input.announcementId, status: "IN_REVIEW", version: input.version, liveFor: null },
    data: { status: nextStatus, updatedAt: latest.updatedAt },
  });
  if (updated.count !== 1) return { kind: "conflict", message: "The notice changed before recording your decision." };

  await database.announcementEvent.create({
    data: {
      revisionId: latest.id,
      revisionVersion: latest.version,
      kind: nextStatus,
      actorId: actor.id,
      actorName: actor.name,
      note: input.reason,
    },
  });
  await database.announcement.update({ where: { id: input.announcementId }, data: { updatedAt: new Date() } });
  return {
    kind: nextStatus === "APPROVED" ? "approved" : "returned",
    announcementId: input.announcementId,
    revisionId: latest.id,
    version: latest.version,
  };
}

export async function publishAnnouncementRevision(
  database: AnnouncementDatabase,
  value: unknown,
  actor: AnnouncementActor,
  siteId = "main",
): Promise<AnnouncementMutationResult> {
  const input = validateAnnouncementPublish(value);
  if (!input) return { kind: "invalid", message: "Confirm the exact approved notice before publishing." };

  await database.$queryRaw`SELECT id FROM "Site" WHERE id = ${siteId} FOR UPDATE`;
  const locked = await database.$queryRaw<{ id: string }[]>`SELECT id FROM "Announcement" WHERE id = ${input.announcementId} AND "siteId" = ${siteId} FOR UPDATE`;
  if (locked.length === 0) return { kind: "conflict", message: "Announcement not found." };

  const existingByOp = await database.announcementEvent.findUnique({
    where: { operationId: input.operationId },
    select: { kind: true, revisionId: true, revisionVersion: true },
  });
  if (existingByOp) {
    if (existingByOp.kind === "PUBLISHED" && existingByOp.revisionId === input.revisionId && existingByOp.revisionVersion === input.version) {
      return { kind: "alreadyPublished", announcementId: input.announcementId, revisionId: input.revisionId, version: input.version };
    }
    return { kind: "conflict", message: "This release identifier was already used for another operation." };
  }

  const announcement = await database.announcement.findUnique({ where: { id: input.announcementId }, select: { liveRevisionId: true } });
  const latest = await database.announcementRevision.findFirst({
    where: { announcementId: input.announcementId },
    orderBy: { number: "desc" },
    include: { liveFor: { select: { id: true } } },
  });
  if (!announcement || !latest || latest.id !== input.revisionId || latest.version !== input.version) {
    return { kind: "conflict", message: "This notice approval is out of date or was cancelled." };
  }

  const transition = publishTransition(latest.status);
  if (transition === "alreadyPublished" && announcement.liveRevisionId === latest.id) {
    return { kind: "alreadyPublished", announcementId: input.announcementId, revisionId: latest.id, version: latest.version };
  }
  if (transition !== "publish" || latest.liveFor) {
    return { kind: "conflict", message: "This notice revision is no longer approved for release." };
  }
  if (announcement.liveRevisionId !== input.expectedLiveRevisionId ||
      (latest.baseRevisionId !== null && latest.baseRevisionId !== announcement.liveRevisionId)) {
    return { kind: "conflict", message: "The live notice changed or was withdrawn. Request a fresh review before publishing." };
  }

  if (!announcement.liveRevisionId) {
    const activeCount = await countActiveLiveAnnouncements(database, siteId);
    if (activeCount >= MAX_ACTIVE_ANNOUNCEMENTS) {
      return {
        kind: "conflict",
        code: "MAX_ACTIVE_ANNOUNCEMENTS",
        message: `There are already ${MAX_ACTIVE_ANNOUNCEMENTS} running announcements. Withdraw one live announcement before publishing another.`,
      };
    }
  }

  const [approvedEvent, submittedEvent] = await Promise.all([
    database.announcementEvent.findUnique({ where: { revisionId_kind: { revisionId: latest.id, kind: "APPROVED" } }, select: { revisionVersion: true } }),
    database.announcementEvent.findUnique({ where: { revisionId_kind: { revisionId: latest.id, kind: "SUBMITTED" } }, select: { actorId: true } }),
  ]);
  if (!approvedEvent || approvedEvent.revisionVersion !== latest.version) {
    return { kind: "conflict", message: "An approval record is required before publishing." };
  }
  if (submittedEvent?.actorId && submittedEvent.actorId === actor.id) {
    return { kind: "forbidden", message: "You cannot publish your own notice submission." };
  }

  const checked = validateAnnouncementContent(latest.title, latest.summary, latest.fullContent);
  if (!checked.valid) return { kind: "invalid", message: checked.message, field: checked.field };

  const updatedRev = await database.announcementRevision.updateMany({
    where: { id: latest.id, announcementId: input.announcementId, status: "APPROVED", version: input.version, liveFor: null },
    data: { status: "PUBLISHED", updatedAt: latest.updatedAt },
  });
  if (updatedRev.count !== 1) return { kind: "conflict", message: "The approved notice changed before release." };

  const now = new Date();
  const updatedAnn = await database.announcement.updateMany({
    where: { id: input.announcementId, siteId, liveRevisionId: input.expectedLiveRevisionId },
    data: { liveRevisionId: latest.id, publishedAt: now, withdrawnAt: null, updatedAt: now },
  });
  if (updatedAnn.count !== 1) throw new Error("The live notice pointer changed during publication.");

  await database.announcementEvent.create({
    data: {
      revisionId: latest.id,
      revisionVersion: latest.version,
      kind: "PUBLISHED",
      actorId: actor.id,
      actorName: actor.name,
      operationId: input.operationId,
    },
  });

  return { kind: "published", announcementId: input.announcementId, revisionId: latest.id, version: latest.version };
}

export async function withdrawAnnouncement(
  database: AnnouncementDatabase,
  value: unknown,
  actor: AnnouncementActor,
  siteId = "main",
): Promise<AnnouncementMutationResult> {
  const parsed = validateAnnouncementWithdraw(value);
  if (!parsed.valid) return { kind: "invalid", message: parsed.message, field: parsed.field };
  const input = parsed.input;

  await database.$queryRaw`SELECT id FROM "Site" WHERE id = ${siteId} FOR UPDATE`;
  const locked = await database.$queryRaw<{ id: string }[]>`SELECT id FROM "Announcement" WHERE id = ${input.announcementId} AND "siteId" = ${siteId} FOR UPDATE`;
  if (locked.length === 0) return { kind: "conflict", message: "Announcement not found." };

  const announcement = await database.announcement.findUnique({
    where: { id: input.announcementId },
    select: {
      id: true,
      liveRevisionId: true,
      liveRevision: { select: { id: true, status: true, version: true, updatedAt: true } },
    },
  });
  if (!announcement || !announcement.liveRevision || announcement.liveRevisionId !== input.expectedLiveRevisionId || announcement.liveRevision.status !== "PUBLISHED") {
    return { kind: "conflict", message: "This notice is no longer published." };
  }

  const now = new Date();
  const liveRev = announcement.liveRevision;

  // Clear live pointer first, mark live revision WITHDRAWN, and record withdrawal event with reason.
  await database.announcement.update({
    where: { id: announcement.id },
    data: { liveRevisionId: null, publishedAt: null, withdrawnAt: now, updatedAt: now },
  });
  await database.announcementRevision.update({
    where: { id: liveRev.id },
    data: { status: "WITHDRAWN", updatedAt: liveRev.updatedAt },
  });
  await database.announcementEvent.create({
    data: {
      revisionId: liveRev.id,
      revisionVersion: liveRev.version,
      kind: "WITHDRAWN",
      actorId: actor.id,
      actorName: actor.name,
      note: input.reason,
    },
  });

  // Cancel all pending drafts, reviews, and queued approvals for this withdrawn notice.
  const pendingRevisions = await database.announcementRevision.findMany({
    where: {
      announcementId: announcement.id,
      status: { in: ["DRAFT", "IN_REVIEW", "CHANGES_REQUESTED", "APPROVED"] },
    },
    select: { id: true, version: true, updatedAt: true },
  });
  for (const pending of pendingRevisions) {
    await database.announcementRevision.update({
      where: { id: pending.id },
      data: { status: "REPLACED", updatedAt: pending.updatedAt },
    });
    await database.announcementEvent.create({
      data: {
        revisionId: pending.id,
        revisionVersion: pending.version,
        kind: "REPLACED",
        actorId: actor.id,
        actorName: actor.name,
        note: "Cancelled by immediate withdrawal",
      },
    });
  }

  return { kind: "withdrawn", announcementId: announcement.id, revisionId: liveRev.id, version: liveRev.version };
}

export async function revertAnnouncementRevision(
  database: AnnouncementDatabase,
  value: unknown,
  actor: AnnouncementActor,
  siteId = "main",
): Promise<AnnouncementMutationResult> {
  const parsed = validateAnnouncementRevert(value);
  if (!parsed.valid) return { kind: "invalid", message: parsed.message, field: parsed.field };
  const input = parsed.input;

  await database.$queryRaw`SELECT id FROM "Site" WHERE id = ${siteId} FOR UPDATE`;
  const locked = await database.$queryRaw<{ id: string }[]>`SELECT id FROM "Announcement" WHERE id = ${input.announcementId} AND "siteId" = ${siteId} FOR UPDATE`;
  if (locked.length === 0) return { kind: "conflict", message: "Announcement not found." };

  const announcement = await database.announcement.findUnique({
    where: { id: input.announcementId },
    select: { liveRevisionId: true },
  });
  const source = await database.announcementRevision.findFirst({
    where: { id: input.sourceRevisionId, announcementId: input.announcementId },
    select: { id: true, number: true, status: true, title: true, summary: true, fullContent: true },
  });
  const latest = await database.announcementRevision.findFirst({
    where: { announcementId: input.announcementId },
    orderBy: { number: "desc" },
    select: { id: true, number: true, version: true, status: true, updatedAt: true },
  });
  if (!announcement || !source || !latest) {
    return { kind: "conflict", message: "The selected notice revision could not be found." };
  }
  if (source.id === latest.id && latest.status === "DRAFT") {
    return { kind: "conflict", message: "This notice revision is already the current editable draft." };
  }
  if (announcement.liveRevisionId && source.id === announcement.liveRevisionId && source.status === "PUBLISHED") {
    return { kind: "conflict", message: "The selected notice version is already the currently deployed live version." };
  }
  const allNoticeRevs = await database.announcementRevision.findMany({
    where: { announcementId: input.announcementId },
    orderBy: { number: "desc" },
    select: { id: true, number: true, status: true },
  });
  const revertibleIds = selectRevertibleRevisionIds(allNoticeRevs, announcement.liveRevisionId);
  if (!revertibleIds.has(source.id)) {
    return {
      kind: "conflict",
      message: `Only the last ${MAX_REVERT_VERSIONS_BACK} published versions can be reverted to their previous version.`,
    };
  }

  // Roll back the live announcement pointer immediately to the previous published revision.
  await database.announcement.update({
    where: { id: input.announcementId },
    data: { liveRevisionId: source.id, withdrawnAt: null, updatedAt: new Date() },
  });

  if (["DRAFT", "IN_REVIEW", "CHANGES_REQUESTED", "APPROVED"].includes(latest.status)) {
    const replaced = await database.announcementRevision.updateMany({
      where: { id: latest.id, announcementId: input.announcementId, status: latest.status, version: latest.version },
      data: { status: "REPLACED", updatedAt: latest.updatedAt },
    });
    if (replaced.count !== 1) {
      return { kind: "conflict", message: "The notice changed while reverting. Reload history and try again." };
    }
    await database.announcementEvent.create({
      data: {
        revisionId: latest.id,
        revisionVersion: latest.version,
        kind: "REPLACED",
        actorId: actor.id,
        actorName: actor.name,
        note: `Replaced by reverted draft from Revision ${source.number}`,
      },
    });
  }

  const created = await database.announcementRevision.create({
    data: {
      announcementId: input.announcementId,
      number: latest.number + 1,
      status: "DRAFT",
      title: source.title,
      summary: source.summary,
      fullContent: source.fullContent,
      version: 1,
      baseRevisionId: source.id,
    },
  });
  await database.announcementEvent.create({
    data: {
      revisionId: created.id,
      revisionVersion: created.version,
      kind: "CREATED",
      actorId: actor.id,
      actorName: actor.name,
      note: `Reverted to Revision ${source.number}: ${input.reason}`,
    },
  });
  await database.announcement.update({ where: { id: input.announcementId }, data: { updatedAt: new Date() } });
  return { kind: "created", announcementId: input.announcementId, revisionId: created.id, version: created.version };
}

export type AnnouncementHistoryRevision = {
  announcementId: string;
  revisionId: string;
  number: number;
  version: number;
  title: string;
  summary: string;
  status: string;
  isLive: boolean;
  canRevert: boolean;
  revertTarget: { id: string; number: number } | null;
  updatedAt: string;
  feedback: { actorName: string; reason: string; createdAt: string } | null;
  withdrawal: { actorName: string; reason: string; createdAt: string } | null;
  revertNote: { actorName: string; reason: string; createdAt: string } | null;
};

export type AnnouncementHistoryEvent = {
  id: string;
  announcementId: string;
  revisionId: string;
  revisionNumber: number;
  revisionVersion: number;
  title: string;
  kind: string;
  actorName: string;
  note: string | null;
  createdAt: string;
};

export type AnnouncementHistoryData = {
  revisions: AnnouncementHistoryRevision[];
  events: AnnouncementHistoryEvent[];
};

export async function readAnnouncementHistory(
  database: Pick<Prisma.TransactionClient, "announcementRevision" | "announcementEvent">,
  siteId = "main",
): Promise<AnnouncementHistoryData> {
  const [rawRevisions, rawEvents] = await Promise.all([
    database.announcementRevision.findMany({
      where: { announcement: { siteId } },
      orderBy: [{ updatedAt: "desc" }, { number: "desc" }],
      select: {
        ...revisionSelect,
        announcementId: true,
        announcement: { select: { liveRevisionId: true } },
      },
    }),
    database.announcementEvent.findMany({
      where: { revision: { announcement: { siteId } } },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        revisionId: true,
        revisionVersion: true,
        kind: true,
        actorName: true,
        note: true,
        createdAt: true,
        revision: { select: { announcementId: true, number: true, title: true } },
      },
    }),
  ]);

  const revisionsByAnnouncement = new Map<string, { liveRevisionId: string | null; list: { id: string; number: number; status: string }[] }>();
  for (const raw of rawRevisions) {
    const existing = revisionsByAnnouncement.get(raw.announcementId);
    if (existing) {
      existing.list.push({ id: raw.id, number: raw.number, status: raw.status });
    } else {
      revisionsByAnnouncement.set(raw.announcementId, {
        liveRevisionId: raw.announcement.liveRevisionId,
        list: [{ id: raw.id, number: raw.number, status: raw.status }],
      });
    }
  }
  const revertTargetsByAnnouncement = new Map<string, Map<string, { targetId: string; targetNumber: number }>>();
  for (const [annId, group] of revisionsByAnnouncement) {
    revertTargetsByAnnouncement.set(annId, selectRevertTargetMap(group.list, group.liveRevisionId));
  }

  const revisions: AnnouncementHistoryRevision[] = rawRevisions.map(raw => {
    const mapped = mapRevision(raw);
    const target = revertTargetsByAnnouncement.get(raw.announcementId)?.get(mapped.id) ?? null;
    return {
      announcementId: raw.announcementId,
      revisionId: mapped.id,
      number: mapped.number,
      version: mapped.version,
      title: mapped.title,
      summary: mapped.summary,
      status: mapped.status,
      isLive: raw.announcement.liveRevisionId === mapped.id && mapped.status === "PUBLISHED",
      canRevert: Boolean(target),
      revertTarget: target ? { id: target.targetId, number: target.targetNumber } : null,
      updatedAt: mapped.updatedAt,
      feedback: mapped.feedback,
      withdrawal: mapped.withdrawal,
      revertNote: mapped.revertNote,
    };
  });

  const events: AnnouncementHistoryEvent[] = rawEvents.map(event => ({
    id: event.id,
    announcementId: event.revision.announcementId,
    revisionId: event.revisionId,
    revisionNumber: event.revision.number,
    revisionVersion: event.revisionVersion,
    title: event.revision.title,
    kind: event.kind,
    actorName: event.actorName,
    note: event.note,
    createdAt: event.createdAt.toISOString(),
  }));

  return { revisions, events };
}

export function createAnnouncementStore(database: PrismaClient, siteId = "main") {
  return {
    create: (value: unknown, actor?: AnnouncementActor) => database.$transaction(tx => createAnnouncementDraft(tx, value, siteId, actor)),
    save: (value: unknown) => database.$transaction(tx => saveAnnouncementDraft(tx, value, siteId)),
    startDraft: (value: unknown, actor: AnnouncementActor) => database.$transaction(tx => startAnnouncementDraft(tx, value, actor, siteId)),
    submit: (value: unknown, actor: AnnouncementActor) => database.$transaction(tx => submitAnnouncementRevision(tx, value, actor, siteId)),
    review: (value: unknown, actor: AnnouncementActor) => database.$transaction(tx => reviewAnnouncementRevision(tx, value, actor, siteId)),
    publish: (value: unknown, actor: AnnouncementActor) => database.$transaction(tx => publishAnnouncementRevision(tx, value, actor, siteId)),
    withdraw: (value: unknown, actor: AnnouncementActor) => database.$transaction(tx => withdrawAnnouncement(tx, value, actor, siteId)),
    revert: (value: unknown, actor: AnnouncementActor) => database.$transaction(tx => revertAnnouncementRevision(tx, value, actor, siteId)),
  };
}
