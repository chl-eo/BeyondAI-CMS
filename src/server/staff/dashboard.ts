import type { PrismaClient } from "../../generated/prisma/client";
import { extractRevertReason } from "../homepage/preview";

type DashboardDatabase = Pick<PrismaClient, "site" | "homepageRevision">;

export async function readLiveRevision(database: DashboardDatabase, siteId = "main") {
  const site = await database.site.findUnique({
    where: { id: siteId },
    select: { liveRevision: { select: { number: true, headline: true, status: true } } },
  });
  return site?.liveRevision?.status === "PUBLISHED" ? site.liveRevision : null;
}

export async function readHomepageDrafts(database: DashboardDatabase, siteId = "main") {
  const rows = await database.homepageRevision.findMany({
    where: { siteId, status: "DRAFT" },
    orderBy: { number: "desc" },
    select: {
      id: true,
      number: true,
      headline: true,
      createdAt: true,
      restoredFrom: { select: { number: true } },
      events: {
        where: { kind: "RESTORED" },
        orderBy: { createdAt: "desc" },
        take: 1,
        select: { actorName: true, note: true, createdAt: true },
      },
    },
  });

  return rows.map(row => {
    const restoredEvent = row.events[0] ?? null;
    const reason = extractRevertReason(restoredEvent?.note);
    return {
      id: row.id,
      number: row.number,
      headline: row.headline,
      createdAt: row.createdAt,
      restoredFromNumber: row.restoredFrom?.number ?? null,
      revertNote: restoredEvent && reason
        ? { actorName: restoredEvent.actorName, reason, createdAt: restoredEvent.createdAt.toISOString() }
        : null,
    };
  });
}
