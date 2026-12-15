import type { PrismaClient } from "../../generated/prisma/client";
import { normalizeHomepageContent, type HomepageContent } from "../../features/homepage/content";

export type PublishedHomepage = {
  name: string;
  headline: string;
  content: HomepageContent;
};

export async function readPublishedHomepage(database: PrismaClient, siteId = "main"): Promise<PublishedHomepage | null> {
  const site = await database.site.findUnique({
    where: { id: siteId },
    select: {
      name: true,
      liveRevision: {
        select: { status: true, headline: true, content: true },
      },
    },
  });

  if (site?.liveRevision?.status !== "PUBLISHED") {
    return null;
  }

  const content = normalizeHomepageContent(site.liveRevision.headline, site.liveRevision.content);
  return { name: site.name, headline: content.headline, content };
}
