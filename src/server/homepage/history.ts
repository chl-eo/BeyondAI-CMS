import type { Prisma, PrismaClient } from "../../generated/prisma/client";
import { normalizeHomepageContent } from "../../features/homepage/content";
import type { HeadlineDraft } from "../../features/homepage/draft";
import {
  MAX_REVERT_VERSIONS_BACK,
  selectRevertibleRevisionIds,
  selectRevertTargetMap,
  validateRestoreDecision,
  validateRevertDecision,
} from "../../features/homepage/revision";
import { revisionSnapshotSelect, toRevisionSnapshot, type RevisionSnapshot } from "./preview";

type HistoryDatabase = Pick<Prisma.TransactionClient, "site" | "homepageRevision" | "homepageEvent" | "$queryRaw">;
export type RestoreActor = { id: string; name: string };

export type HistoryRevisionItem = RevisionSnapshot & {
  isLive: boolean;
  canRestore: boolean;
  canRevert: boolean;
  revertTarget: { id: string; number: number } | null;
};

export type HistoryEventItem = {
  id: string;
  revisionId: string;
  revisionNumber: number;
  revisionVersion: number;
  kind: string;
  actorName: string;
  note: string | null;
  createdAt: string;
};

export type HomepageHistoryData = {
  live: RevisionSnapshot | null;
  latest: HistoryRevisionItem | null;
  hasWorkInProgress: boolean;
  revisions: HistoryRevisionItem[];
  events: HistoryEventItem[];
};

export type RestoreResult =
  | { kind: "restored"; draft: HeadlineDraft; sourceRevisionNumber: number; replacedRevisionNumber: number | null }
  | { kind: "invalid" | "conflict"; message: string; field?: "reason" };

export type RestoreStore = {
  restore(input: unknown, actor: RestoreActor): Promise<RestoreResult>;
};

export type RevertStore = {
  revert(input: unknown, actor: RestoreActor): Promise<RestoreResult>;
};

export async function readHomepageHistory(
  database: Pick<Prisma.TransactionClient, "site" | "homepageRevision" | "homepageEvent">,
  siteId = "main",
): Promise<HomepageHistoryData> {
  const [site, rawRevisions, rawEvents] = await Promise.all([
    database.site.findUnique({
      where: { id: siteId },
      select: { liveRevisionId: true, liveRevision: { select: revisionSnapshotSelect } },
    }),
    database.homepageRevision.findMany({
      where: { siteId },
      orderBy: { number: "desc" },
      select: revisionSnapshotSelect,
    }),
    database.homepageEvent.findMany({
      where: { revision: { siteId } },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        revisionId: true,
        revisionVersion: true,
        kind: true,
        actorName: true,
        note: true,
        createdAt: true,
        revision: { select: { number: true } },
      },
    }),
  ]);

  const liveId = site?.liveRevision?.status === "PUBLISHED" ? site.liveRevision.id : null;
  const live = site?.liveRevision?.status === "PUBLISHED" ? toRevisionSnapshot(site.liveRevision) : null;
  const latestId = rawRevisions[0]?.id ?? null;
  const revertTargets = selectRevertTargetMap(rawRevisions, liveId);

  const revisions: HistoryRevisionItem[] = rawRevisions.map(raw => {
    const snap = toRevisionSnapshot(raw);
    const isLive = snap.id === liveId;
    const isActiveDraft = snap.id === latestId && snap.status === "DRAFT";
    const target = revertTargets.get(snap.id) ?? null;
    return {
      ...snap,
      isLive,
      canRestore: !isActiveDraft,
      canRevert: Boolean(target),
      revertTarget: target ? { id: target.targetId, number: target.targetNumber } : null,
    };
  });

  const latest = revisions[0] ?? null;
  const hasWorkInProgress = Boolean(
    latest && ["DRAFT", "IN_REVIEW", "CHANGES_REQUESTED", "APPROVED"].includes(latest.status),
  );

  const events: HistoryEventItem[] = rawEvents.map(event => ({
    id: event.id,
    revisionId: event.revisionId,
    revisionNumber: event.revision.number,
    revisionVersion: event.revisionVersion,
    kind: event.kind,
    actorName: event.actorName,
    note: event.note,
    createdAt: event.createdAt.toISOString(),
  }));

  return { live, latest, hasWorkInProgress, revisions, events };
}

async function cloneHomepageRevisionAsDraft(
  database: HistoryDatabase,
  sourceRevisionId: string,
  actor: RestoreActor,
  siteId: string,
  customReason: string | null,
): Promise<RestoreResult> {
  await database.$queryRaw`SELECT id FROM "Site" WHERE id = ${siteId} FOR UPDATE`;
  const site = await database.site.findUnique({ where: { id: siteId }, select: { liveRevisionId: true } });
  if (!site) return { kind: "conflict", message: "The homepage site record is missing." };

  const source = await database.homepageRevision.findFirst({
    where: { id: sourceRevisionId, siteId },
    select: { id: true, number: true, status: true, headline: true, content: true, welcomePhotoAssetId: true, photoAssetId: true },
  });
  if (!source) return { kind: "conflict", message: "The selected revision could not be found." };

  const latest = await database.homepageRevision.findFirst({
    where: { siteId },
    orderBy: { number: "desc" },
    select: { id: true, number: true, version: true, status: true, updatedAt: true },
  });
  if (!latest) return { kind: "conflict", message: "No homepage revisions exist for this site." };

  if (source.id === latest.id && latest.status === "DRAFT") {
    return { kind: "conflict", message: "This revision is already the current editable draft." };
  }

  if (customReason !== null) {
    if (site.liveRevisionId && source.id === site.liveRevisionId && source.status === "PUBLISHED") {
      return { kind: "conflict", message: "The selected version is already the currently deployed live version." };
    }
    const allRevisions = await database.homepageRevision.findMany({
      where: { siteId },
      orderBy: { number: "desc" },
      select: { id: true, number: true, status: true },
    });
    const revertibleIds = selectRevertibleRevisionIds(allRevisions, site.liveRevisionId);
    if (!revertibleIds.has(source.id)) {
      return {
        kind: "conflict",
        message: `Only the last ${MAX_REVERT_VERSIONS_BACK} published versions can be reverted to their previous version.`,
      };
    }

    // Roll back the live homepage immediately to the selected previous published version.
    await database.site.update({
      where: { id: siteId },
      data: { liveRevisionId: source.id },
    });
  }

  let replacedRevisionNumber: number | null = null;
  if (["DRAFT", "IN_REVIEW", "CHANGES_REQUESTED", "APPROVED"].includes(latest.status)) {
    const replaced = await database.homepageRevision.updateMany({
      where: { id: latest.id, siteId, status: latest.status, version: latest.version },
      data: { status: "REPLACED", updatedAt: latest.updatedAt },
    });
    if (replaced.count !== 1) {
      return { kind: "conflict", message: "The current draft or review changed while restoring. Reload history and try again." };
    }
    await database.homepageEvent.create({
      data: {
        revisionId: latest.id,
        revisionVersion: latest.version,
        kind: "REPLACED",
        actorId: actor.id,
        actorName: actor.name,
        note: customReason
          ? `Replaced by reverted draft from Revision ${source.number}`
          : `Replaced by restored draft from Revision ${source.number}`,
      },
    });
    replacedRevisionNumber = latest.number;
  }

  const content = normalizeHomepageContent(source.headline, source.content);
  const nextLiveId = customReason !== null ? source.id : site.liveRevisionId;
  const created = await database.homepageRevision.create({
    data: {
      siteId,
      number: latest.number + 1,
      status: "DRAFT",
      headline: content.headline,
      content,
      welcomePhotoAssetId: source.welcomePhotoAssetId ?? null,
      photoAssetId: source.photoAssetId ?? null,
      version: 1,
      baseRevisionId: nextLiveId,
      restoredFromRevisionId: source.id,
    },
  });

  const event = await database.homepageEvent.create({
    data: {
      revisionId: created.id,
      revisionVersion: created.version,
      kind: "RESTORED",
      actorId: actor.id,
      actorName: actor.name,
      note: customReason ?? `Restored from Revision ${source.number}`,
    },
  });

  return {
    kind: "restored",
    sourceRevisionNumber: source.number,
    replacedRevisionNumber,
    draft: {
      id: created.id,
      number: created.number,
      version: created.version,
      headline: content.headline,
      content,
      welcomePhotoAssetId: created.welcomePhotoAssetId ?? null,
      photoAssetId: created.photoAssetId ?? null,
      updatedAt: created.updatedAt.toISOString(),
      restoredFromNumber: source.number,
      revertNote: customReason
        ? { actorName: actor.name, reason: customReason, createdAt: event.createdAt.toISOString() }
        : null,
    },
  };
}

export async function restoreHomepageRevision(
  database: HistoryDatabase,
  value: unknown,
  actor: RestoreActor,
  siteId = "main",
): Promise<RestoreResult> {
  const input = validateRestoreDecision(value);
  if (!input) return { kind: "invalid", message: "Confirm restoring the selected revision as a new draft." };
  return cloneHomepageRevisionAsDraft(database, input.sourceRevisionId, actor, siteId, null);
}

export async function revertHomepageRevision(
  database: HistoryDatabase,
  value: unknown,
  actor: RestoreActor,
  siteId = "main",
): Promise<RestoreResult> {
  const parsed = validateRevertDecision(value);
  if (!parsed.valid) return { kind: "invalid", message: parsed.message, field: parsed.field };
  return cloneHomepageRevisionAsDraft(database, parsed.input.sourceRevisionId, actor, siteId, parsed.input.reason);
}

export function createRestoreStore(database: PrismaClient, siteId = "main"): RestoreStore {
  return {
    restore: (input, actor) => database.$transaction(transaction => restoreHomepageRevision(transaction, input, actor, siteId)),
  };
}

export function createRevertStore(database: PrismaClient, siteId = "main"): RevertStore {
  return {
    revert: (input, actor) => database.$transaction(transaction => revertHomepageRevision(transaction, input, actor, siteId)),
  };
}
