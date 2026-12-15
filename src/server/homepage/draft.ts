import type { Prisma, PrismaClient } from "../../generated/prisma/client";
import { validateDraftInput, type DraftSaveResult, type HeadlineDraft } from "../../features/homepage/draft";

type DraftDatabase = Pick<Prisma.TransactionClient, "site" | "homepageRevision" | "$queryRaw">;

export type DraftStore = {
  read(): Promise<HeadlineDraft | null>;
  save(input: unknown): Promise<DraftSaveResult>;
};

export async function readHeadlineDraft(database: DraftDatabase, siteId = "main"): Promise<HeadlineDraft | null> {
  const latest = await database.homepageRevision.findFirst({
    where: { siteId },
    orderBy: { number: "desc" },
    select: {
      id: true, number: true, headline: true, version: true, updatedAt: true, status: true,
      liveFor: { select: { id: true } },
    },
  });
  if (!latest || latest.status !== "DRAFT" || latest.liveFor) return null;
  return {
    id: latest.id, number: latest.number, headline: latest.headline,
    version: latest.version, updatedAt: latest.updatedAt.toISOString(),
  };
}

// The caller supplies a transaction so checking the current draft and saving are one operation.
export async function saveHeadlineDraft(database: DraftDatabase, value: unknown, siteId = "main"): Promise<DraftSaveResult> {
  const parsed = validateDraftInput(value);
  if (!parsed.valid) return { kind: "invalid", message: parsed.message, field: parsed.field };
  const input = parsed.input;

  await database.$queryRaw`SELECT id FROM "Site" WHERE id = ${siteId} FOR UPDATE`;
  const current = await readHeadlineDraft(database, siteId);
  if (!current || current.id !== input.revisionId || current.version !== input.version) {
    return { kind: "conflict", draft: current };
  }
  const updated = await database.homepageRevision.updateMany({
    where: { id: current.id, siteId, status: "DRAFT", version: input.version, liveFor: null },
    data: { headline: input.headline, version: { increment: 1 } },
  });
  if (updated.count !== 1) return { kind: "conflict", draft: await readHeadlineDraft(database, siteId) };
  const saved = await readHeadlineDraft(database, siteId);
  if (!saved) throw new Error("The saved draft could not be read.");
  return { kind: "saved", draft: saved };
}

export function createDraftStore(database: PrismaClient, siteId = "main"): DraftStore {
  return {
    read: () => readHeadlineDraft(database, siteId),
    save: input => database.$transaction(transaction => saveHeadlineDraft(transaction, input, siteId)),
  };
}
