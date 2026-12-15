import type { Prisma, PrismaClient } from "../../generated/prisma/client";
import { normalizeHomepageContent } from "../../features/homepage/content";
import { validateDraftInput, type DraftSaveResult, type HeadlineDraft } from "../../features/homepage/draft";
import { validateStartDraftDecision } from "../../features/homepage/revision";

type DraftDatabase = Pick<Prisma.TransactionClient, "site" | "homepageRevision" | "homepageEvent" | "$queryRaw">;

export type StaffActor = { id: string; name: string };

export type DraftStore = {
  read(): Promise<HeadlineDraft | null>;
  save(input: unknown): Promise<DraftSaveResult>;
};

export type StartDraftResult =
  | { kind: "created"; draft: HeadlineDraft; replacedRevisionNumber: number | null }
  | { kind: "existing"; draft: HeadlineDraft }
  | { kind: "invalid" | "conflict"; message: string };

export type StartDraftStore = {
  start(input: unknown, actor: StaffActor): Promise<StartDraftResult>;
};

export async function readHeadlineDraft(
  database: Pick<Prisma.TransactionClient, "homepageRevision">,
  siteId = "main",
): Promise<HeadlineDraft | null> {
  const latest = await database.homepageRevision.findFirst({
    where: { siteId },
    orderBy: { number: "desc" },
    select: {
      id: true, number: true, headline: true, content: true, version: true, updatedAt: true, status: true,
      liveFor: { select: { id: true } },
      restoredFrom: { select: { number: true } },
    },
  });
  if (!latest || latest.status !== "DRAFT" || latest.liveFor) return null;
  const content = normalizeHomepageContent(latest.headline, latest.content);
  return {
    id: latest.id,
    number: latest.number,
    headline: content.headline,
    content,
    version: latest.version,
    updatedAt: latest.updatedAt.toISOString(),
    restoredFromNumber: latest.restoredFrom?.number ?? null,
  };
}

// The caller supplies a transaction so checking the current draft and saving are one operation.
export async function saveHeadlineDraft(
  database: Pick<Prisma.TransactionClient, "site" | "homepageRevision" | "$queryRaw">,
  value: unknown,
  siteId = "main",
): Promise<DraftSaveResult> {
  const parsed = validateDraftInput(value);
  if (!parsed.valid) return { kind: "invalid", message: parsed.message, field: parsed.field, section: parsed.section };
  const input = parsed.input;

  await database.$queryRaw`SELECT id FROM "Site" WHERE id = ${siteId} FOR UPDATE`;
  const current = await readHeadlineDraft(database, siteId);
  if (!current || current.id !== input.revisionId || current.version !== input.version) {
    return { kind: "conflict", draft: current };
  }

  const nextContent = input.content
    ? input.content
    : { ...current.content, headline: input.headline };

  const updated = await database.homepageRevision.updateMany({
    where: { id: current.id, siteId, status: "DRAFT", version: input.version, liveFor: null },
    data: { headline: nextContent.headline, content: nextContent, version: { increment: 1 } },
  });
  if (updated.count !== 1) return { kind: "conflict", draft: await readHeadlineDraft(database, siteId) };
  const saved = await readHeadlineDraft(database, siteId);
  if (!saved) throw new Error("The saved draft could not be read.");
  return { kind: "saved", draft: saved };
}

export async function startNewHomepageDraft(
  database: DraftDatabase,
  value: unknown,
  actor: StaffActor,
  siteId = "main",
): Promise<StartDraftResult> {
  const input = validateStartDraftDecision(value);
  if (!input) return { kind: "invalid", message: "Confirm starting a new draft." };

  await database.$queryRaw`SELECT id FROM "Site" WHERE id = ${siteId} FOR UPDATE`;
  const site = await database.site.findUnique({ where: { id: siteId }, select: { liveRevisionId: true } });
  if (!site) return { kind: "conflict", message: "The homepage site record is missing." };

  const latest = await database.homepageRevision.findFirst({
    where: { siteId },
    orderBy: { number: "desc" },
    select: { id: true, number: true, version: true, status: true, headline: true, content: true, updatedAt: true },
  });
  if (!latest) return { kind: "conflict", message: "No existing homepage revision was found." };

  if (latest.status === "DRAFT") {
    const existing = await readHeadlineDraft(database, siteId);
    if (!existing) return { kind: "conflict", message: "Could not load the active draft." };
    return { kind: "existing", draft: existing };
  }

  let replacedRevisionNumber: number | null = null;
  if (latest.status === "IN_REVIEW" || latest.status === "APPROVED") {
    if (!input.replacePending) {
      return {
        kind: "conflict",
        message: "Confirm replacing the pending revision before starting a new draft. Replacing it invalidates its review or approval.",
      };
    }
    const replaced = await database.homepageRevision.updateMany({
      where: { id: latest.id, siteId, status: latest.status, version: latest.version },
      data: { status: "REPLACED", updatedAt: latest.updatedAt },
    });
    if (replaced.count !== 1) return { kind: "conflict", message: "The current revision changed. Reload and try again." };
    await database.homepageEvent.create({
      data: {
        revisionId: latest.id,
        revisionVersion: latest.version,
        kind: "REPLACED",
        actorId: actor.id,
        actorName: actor.name,
        note: `Replaced by new draft Revision ${latest.number + 1}`,
      },
    });
    replacedRevisionNumber = latest.number;
  }

  const content = normalizeHomepageContent(latest.headline, latest.content);
  const created = await database.homepageRevision.create({
    data: {
      siteId,
      number: latest.number + 1,
      status: "DRAFT",
      headline: content.headline,
      content,
      version: 1,
      baseRevisionId: site.liveRevisionId,
    },
  });

  return {
    kind: "created",
    replacedRevisionNumber,
    draft: {
      id: created.id,
      number: created.number,
      version: created.version,
      headline: content.headline,
      content,
      updatedAt: created.updatedAt.toISOString(),
      restoredFromNumber: null,
    },
  };
}

export function createDraftStore(database: PrismaClient, siteId = "main"): DraftStore {
  return {
    read: () => readHeadlineDraft(database, siteId),
    save: input => database.$transaction(transaction => saveHeadlineDraft(transaction, input, siteId)),
  };
}

export function createStartDraftStore(database: PrismaClient, siteId = "main"): StartDraftStore {
  return {
    start: (input, actor) => database.$transaction(transaction => startNewHomepageDraft(transaction, input, actor, siteId)),
  };
}
