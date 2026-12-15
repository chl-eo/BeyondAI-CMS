import type { Prisma, PrismaClient } from "../../generated/prisma/client";
import { normalizeHomepageContent, validateHomepageContent } from "../../features/homepage/content";
import { submissionTransition, validateSubmission } from "../../features/homepage/revision";

type SubmissionDatabase = Pick<Prisma.TransactionClient, "site" | "homepageRevision" | "homepageEvent" | "$queryRaw">;
export type SubmissionActor = { id: string; name: string };
export type SubmissionResult =
  | { kind: "submitted" | "alreadySubmitted"; revisionId: string; version: number; actorName: string; submittedAt: string }
  | { kind: "invalid" | "conflict"; message: string };

export type SubmissionStore = { submit(input: unknown, actor: SubmissionActor): Promise<SubmissionResult> };

// All content writes and transitions lock the same site before checking the saved version.
export async function submitHomepageRevision(database: SubmissionDatabase, value: unknown, actor: SubmissionActor, siteId = "main"): Promise<SubmissionResult> {
  const input = validateSubmission(value);
  if (!input) return { kind: "invalid", message: "Confirm the exact saved revision before submitting." };
  await database.$queryRaw`SELECT id FROM "Site" WHERE id = ${siteId} FOR UPDATE`;
  const site = await database.site.findUnique({ where: { id: siteId }, select: { liveRevisionId: true } });
  const current = await database.homepageRevision.findFirst({
    where: { siteId }, orderBy: { number: "desc" },
    include: { liveFor: { select: { id: true } } },
  });
  if (!current || current.id !== input.revisionId || current.version !== input.version || current.liveFor) {
    return { kind: "conflict", message: "This preview is out of date. Reopen the homepage editor and preview the saved revision again." };
  }
  const transition = submissionTransition(current.status);
  if (transition === "blocked") return { kind: "conflict", message: "This revision cannot be submitted." };
  if (transition === "alreadySubmitted") {
    const event = await database.homepageEvent.findUnique({ where: { revisionId_kind: { revisionId: current.id, kind: "SUBMITTED" } } });
    if (!event || event.revisionVersion !== current.version) return { kind: "conflict", message: "The submission record could not be verified." };
    return { kind: "alreadySubmitted", revisionId: current.id, version: current.version, actorName: event.actorName, submittedAt: event.createdAt.toISOString() };
  }
  const normalized = normalizeHomepageContent(current.headline, current.content);
  const validation = validateHomepageContent(normalized);
  if (!validation.valid) {
    return { kind: "invalid", message: "The saved homepage content is invalid. Correct it in the editor before submitting." };
  }
  const updated = await database.homepageRevision.updateMany({
    where: { id: current.id, siteId, status: "DRAFT", version: input.version, liveFor: null },
    data: { status: "IN_REVIEW", baseRevisionId: site?.liveRevisionId ?? null, updatedAt: current.updatedAt },
  });
  if (updated.count !== 1) return { kind: "conflict", message: "The saved revision changed. Reopen preview before submitting." };
  const event = await database.homepageEvent.create({ data: {
    revisionId: current.id, revisionVersion: current.version, kind: "SUBMITTED", actorId: actor.id, actorName: actor.name,
  } });
  return { kind: "submitted", revisionId: current.id, version: current.version, actorName: event.actorName, submittedAt: event.createdAt.toISOString() };
}

export function createSubmissionStore(database: PrismaClient): SubmissionStore {
  return { submit: (input, actor) => database.$transaction(transaction => submitHomepageRevision(transaction, input, actor)) };
}
