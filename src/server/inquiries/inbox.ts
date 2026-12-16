import type { Prisma, PrismaClient } from "../../generated/prisma/client";
import { isRevisionId } from "../../features/homepage/revision";

type InboxDatabase = Pick<Prisma.TransactionClient, "inquiry" | "rateLimit">;

export type InquiryListItem = {
  id: string;
  shortId: string;
  topic: string;
  handled: boolean;
  createdAt: string;
};

export type InquiryDetail = InquiryListItem & {
  replyEmail: string;
  message: string;
};

function toShortId(id: string) {
  return id.slice(0, 8).toUpperCase();
}

export async function readInquiryList(
  database: Pick<Prisma.TransactionClient, "inquiry">,
  siteId = "main",
): Promise<InquiryListItem[]> {
  const rows = await database.inquiry.findMany({
    where: { siteId },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    select: { id: true, topic: true, handled: true, createdAt: true },
  });
  return rows.map(row => ({
    id: row.id,
    shortId: toShortId(row.id),
    topic: row.topic,
    handled: row.handled,
    createdAt: row.createdAt.toISOString(),
  }));
}

export async function readInquiryDetail(
  database: Pick<Prisma.TransactionClient, "inquiry">,
  inquiryId: unknown,
  siteId = "main",
): Promise<InquiryDetail | null> {
  if (!isRevisionId(inquiryId)) return null;
  const row = await database.inquiry.findFirst({
    where: { id: inquiryId, siteId },
    select: { id: true, topic: true, replyEmail: true, message: true, handled: true, createdAt: true },
  });
  if (!row) return null;
  return {
    id: row.id,
    shortId: toShortId(row.id),
    topic: row.topic,
    replyEmail: row.replyEmail,
    message: row.message,
    handled: row.handled,
    createdAt: row.createdAt.toISOString(),
  };
}

export function validateInquiryStatusUpdate(value: unknown) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const input = value as Record<string, unknown>;
  if (Object.keys(input).some(key => key !== "handled") || typeof input.handled !== "boolean") return null;
  return { handled: input.handled };
}

export type UpdateInquiryResult =
  | { kind: "updated"; inquiry: InquiryDetail }
  | { kind: "invalid" | "notFound"; message: string };

export async function updateInquiryHandled(
  database: Pick<Prisma.TransactionClient, "inquiry">,
  inquiryId: unknown,
  value: unknown,
  siteId = "main",
): Promise<UpdateInquiryResult> {
  if (!isRevisionId(inquiryId)) return { kind: "notFound", message: "Inquiry not found." };
  const parsed = validateInquiryStatusUpdate(value);
  if (!parsed) return { kind: "invalid", message: "Specify whether the inquiry is handled." };

  const updated = await database.inquiry.updateMany({
    where: { id: inquiryId, siteId },
    data: { handled: parsed.handled },
  });
  if (updated.count !== 1) return { kind: "notFound", message: "Inquiry not found." };
  const inquiry = await readInquiryDetail(database, inquiryId, siteId);
  if (!inquiry) return { kind: "notFound", message: "Inquiry not found." };
  return { kind: "updated", inquiry };
}

export async function resetDemoInquiries(database: InboxDatabase, siteId = "main") {
  const deleted = await database.inquiry.deleteMany({ where: { siteId } });
  await database.rateLimit.deleteMany({ where: { key: `inquiry:${siteId}` } });
  return deleted.count;
}

export function createInboxStore(database: PrismaClient, siteId = "main") {
  return {
    list: () => readInquiryList(database, siteId),
    detail: (inquiryId: unknown) => readInquiryDetail(database, inquiryId, siteId),
    update: (inquiryId: unknown, value: unknown) => updateInquiryHandled(database, inquiryId, value, siteId),
  };
}
