import type { PrismaClient } from "../../generated/prisma/client";

export async function readPublishedHomepage(database: PrismaClient, siteId = "main") {
  const site = await database.site.findUnique({
    where: { id: siteId },
    select: {
      name: true,
      liveRevision: {
        select: { status: true, headline: true },
      },
    },
  });

  if (site?.liveRevision?.status !== "PUBLISHED") {
    return null;
  }

  return { name: site.name, headline: site.liveRevision.headline };
}
