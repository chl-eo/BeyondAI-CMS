import type { PrismaClient } from "../../generated/prisma/client";

type DashboardDatabase = Pick<PrismaClient, "site" | "homepageRevision">;

export async function readLiveRevision(database: DashboardDatabase, siteId = "main") {
  const site = await database.site.findUnique({
    where: { id: siteId },
    select: { liveRevision: { select: { number: true, headline: true, status: true } } },
  });
  return site?.liveRevision?.status === "PUBLISHED" ? site.liveRevision : null;
}

export function readHomepageDrafts(database: DashboardDatabase, siteId = "main") {
  return database.homepageRevision.findMany({
    where: { siteId, status: "DRAFT" },
    orderBy: { number: "desc" },
    select: { id: true, number: true, headline: true, createdAt: true },
  });
}
