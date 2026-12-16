import { createHash, randomUUID } from "node:crypto";
import type { Prisma, PrismaClient } from "../../generated/prisma/client";
import { allHomepageProgramTitles, normalizeHomepageContent } from "../../features/homepage/content";
import { INQUIRY_TOPICS, validateInquiryInput } from "../../features/inquiries/rules";

type InquiryDatabase = Pick<Prisma.TransactionClient, "inquiry" | "rateLimit" | "$queryRaw"> & {
  site?: Pick<Prisma.TransactionClient["site"], "findUnique">;
};

export const INQUIRY_RATE_LIMIT_WINDOW_MS = 60_000;
export const INQUIRY_RATE_LIMIT_MAX = 5;
export const INQUIRY_DEDUP_WINDOW_MS = 60_000;

export type InquirySubmitResult =
  | { kind: "created" | "duplicate" }
  | { kind: "invalid"; message: string; field?: "topic" | "email" | "message" }
  | { kind: "rateLimited"; message: string };

export type InquirySubmitOptions = {
  siteId?: string;
  now?: Date;
  rateLimitMax?: number;
};

export function computeInquiryDedupKey(siteId: string, topic: string, email: string, message: string) {
  return createHash("sha256").update([siteId, topic, email.toLowerCase(), message].join("\0")).digest("hex");
}

export async function submitPublicInquiry(
  database: InquiryDatabase,
  value: unknown,
  options: InquirySubmitOptions = {},
): Promise<InquirySubmitResult> {
  const siteId = options.siteId ?? "main";
  let allowedTopics: readonly string[] = INQUIRY_TOPICS;
  if (database.site) {
    const site = await database.site.findUnique({
      where: { id: siteId },
      select: { liveRevision: { select: { status: true, headline: true, content: true } } },
    });
    if (site?.liveRevision?.status === "PUBLISHED") {
      const liveContent = normalizeHomepageContent(site.liveRevision.headline, site.liveRevision.content);
      allowedTopics = ["Admissions", ...allHomepageProgramTitles(liveContent)];
    }
  }
  const parsed = validateInquiryInput(value, allowedTopics);
  if (!parsed.valid) return { kind: "invalid", message: parsed.message, field: parsed.field };

  const now = options.now ?? new Date();
  const nowMs = now.getTime();
  const rateLimitMax = options.rateLimitMax ?? INQUIRY_RATE_LIMIT_MAX;
  const dedupKey = computeInquiryDedupKey(siteId, parsed.input.topic, parsed.input.email, parsed.input.message);

  // Serialize deduplication and rate-limit checks cleanly per site.
  await database.$queryRaw`SELECT pg_advisory_xact_lock(730020)::text`;

  if (parsed.input.submissionId) {
    const existingById = await database.inquiry.findUnique({
      where: { submissionId: parsed.input.submissionId },
      select: { id: true },
    });
    if (existingById) return { kind: "duplicate" };
  }

  const dedupSince = new Date(nowMs - INQUIRY_DEDUP_WINDOW_MS);
  const recentDuplicate = await database.inquiry.findFirst({
    where: { siteId, dedupKey, createdAt: { gte: dedupSince } },
    select: { id: true },
  });
  if (recentDuplicate) return { kind: "duplicate" };

  const rateKey = `inquiry:${siteId}`;
  const currentLimit = await database.rateLimit.findUnique({ where: { key: rateKey } });
  const withinWindow = Boolean(currentLimit && nowMs - Number(currentLimit.lastRequest) < INQUIRY_RATE_LIMIT_WINDOW_MS);
  if (withinWindow && currentLimit && currentLimit.count >= rateLimitMax) {
    return { kind: "rateLimited", message: "Too many questions right now. Please try again in a minute." };
  }

  if (currentLimit) {
    await database.rateLimit.update({
      where: { key: rateKey },
      data: withinWindow
        ? { count: { increment: 1 } }
        : { count: 1, lastRequest: BigInt(nowMs) },
    });
  } else {
    await database.rateLimit.create({
      data: { id: randomUUID(), key: rateKey, count: 1, lastRequest: BigInt(nowMs) },
    });
  }

  await database.inquiry.create({
    data: {
      siteId,
      topic: parsed.input.topic,
      replyEmail: parsed.input.email,
      message: parsed.input.message,
      handled: false,
      dedupKey,
      submissionId: parsed.input.submissionId,
      createdAt: now,
    },
  });

  return { kind: "created" };
}

export function createInquiryStore(database: PrismaClient, siteId = "main") {
  return {
    submit: (value: unknown) => database.$transaction(tx => submitPublicInquiry(tx, value, { siteId })),
  };
}
