import type { PrismaClient } from "../../generated/prisma/client";
import { DEFAULT_HOMEPAGE_CONTENT } from "../../features/homepage/content";

export async function seedHomepage(database: PrismaClient, siteId = "main") {
  return database.$transaction(async (transaction) => {
    // Serialize simultaneous seed commands before checking for existing revisions.
    await transaction.$queryRaw`SELECT pg_advisory_xact_lock(730005)::text`;

    await transaction.site.upsert({
      where: { id: siteId },
      update: {},
      create: { id: siteId, name: "Mindspire University" },
    });

    const existing = await transaction.homepageRevision.findFirst({
      where: { siteId },
      select: { id: true },
    });
    if (existing) return false;

    const publishedContent = { ...DEFAULT_HOMEPAGE_CONTENT };
    const published = await transaction.homepageRevision.create({
      data: {
        siteId,
        number: 1,
        status: "PUBLISHED",
        headline: publishedContent.headline,
        content: publishedContent,
      },
    });
    const draftContent = {
      ...DEFAULT_HOMEPAGE_CONTENT,
      headline: "How did you reach that conclusion?",
    };
    await transaction.homepageRevision.create({
      data: {
        siteId,
        number: 2,
        status: "DRAFT",
        headline: draftContent.headline,
        content: draftContent,
        baseRevisionId: published.id,
      },
    });
    await transaction.site.update({
      where: { id: siteId },
      data: { liveRevisionId: published.id },
    });
    return true;
  });
}
