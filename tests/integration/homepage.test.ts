import "dotenv/config";
import { randomUUID } from "node:crypto";
import { afterAll, afterEach, beforeEach, expect, test } from "vitest";
import { createDatabaseClient } from "../../src/server/database/client";
import { getTestDatabaseUrl } from "../../src/server/database/environment";
import { readPublishedHomepage } from "../../src/server/homepage/read";
import { seedHomepage } from "../../src/server/homepage/seed";
import { readHomepageDrafts, readLiveRevision } from "../../src/server/staff/dashboard";

const database = createDatabaseClient(getTestDatabaseUrl(process.env));
let siteId: string;

beforeEach(async () => {
  siteId = "homepage-test-" + randomUUID();
  await database.site.create({ data: { id: siteId, name: "Mindspire University" } });
});

afterEach(async () => {
  await database.$transaction([
    database.site.updateMany({ where: { id: siteId }, data: { liveRevisionId: null } }),
    database.site.deleteMany({ where: { id: siteId } }),
  ]);
});

afterAll(async () => {
  await database.$disconnect();
});

test("a newer draft does not replace the published headline", async () => {
  await seedHomepage(database, siteId);
  const revisions = await database.homepageRevision.findMany({
    where: { siteId }, orderBy: { number: "asc" },
  });

  expect(revisions.map(revision => revision.status)).toEqual(["PUBLISHED", "DRAFT"]);
  expect(await readPublishedHomepage(database, siteId)).toMatchObject({
    name: "Mindspire University",
    headline: revisions[0].headline,
  });
});

test("the live reference selects the published revision, even when a newer published version exists", async () => {
  await seedHomepage(database, siteId);
  await database.homepageRevision.create({
    data: { siteId, number: 3, status: "PUBLISHED", headline: "A different published version" },
  });

  expect((await readPublishedHomepage(database, siteId))?.headline).toBe(
    "How did you arrive at that conclusion?",
  );
});

test("a draft cannot be read publicly even if the live reference points at it", async () => {
  await seedHomepage(database, siteId);
  const draft = await database.homepageRevision.findUniqueOrThrow({
    where: { siteId_number: { siteId, number: 2 } },
  });
  await database.site.update({
    where: { id: siteId }, data: { liveRevisionId: draft.id },
  });

  expect(await readPublishedHomepage(database, siteId)).toBeNull();
  expect(await readLiveRevision(database, siteId)).toBeNull();
});

test("staff work lists show only this site's drafts and its selected published revision", async () => {
  await seedHomepage(database, siteId);
  await database.homepageRevision.create({
    data: { siteId, number: 3, headline: "The newest private draft" },
  });
  const drafts = await readHomepageDrafts(database, siteId);
  expect(drafts.map(draft => draft.number)).toEqual([3, 2]);
  expect((await readLiveRevision(database, siteId))?.number).toBe(1);
  expect(await readHomepageDrafts(database, "missing-" + siteId)).toEqual([]);
});

test("an unseeded or missing site has no published homepage", async () => {
  expect(await readPublishedHomepage(database, siteId)).toBeNull();
  expect(await readPublishedHomepage(database, randomUUID())).toBeNull();
});

test("rerunning the seed preserves existing edits and the live reference", async () => {
  await seedHomepage(database, siteId);
  await database.site.update({ where: { id: siteId }, data: { name: "Edited university name" } });
  await database.homepageRevision.update({
    where: { siteId_number: { siteId, number: 2 } },
    data: { headline: "An edited draft" },
  });
  const before = await database.site.findUniqueOrThrow({
    where: { id: siteId },
    include: { homepageRevisions: { orderBy: { number: "asc" } } },
  });

  expect(await seedHomepage(database, siteId)).toBe(false);
  expect(await database.site.findUniqueOrThrow({
    where: { id: siteId },
    include: { homepageRevisions: { orderBy: { number: "asc" } } },
  })).toEqual(before);
});

test("concurrent seed runs create one published revision and one draft", async () => {
  const results = await Promise.all([
    seedHomepage(database, siteId),
    seedHomepage(database, siteId),
  ]);

  expect(results.filter(Boolean)).toHaveLength(1);
  expect(await database.homepageRevision.count({ where: { siteId } })).toBe(2);
  expect(await readPublishedHomepage(database, siteId)).not.toBeNull();
});

test("the database rejects a live reference to another site's revision", async () => {
  await seedHomepage(database, siteId);
  const revision = await database.homepageRevision.findUniqueOrThrow({
    where: { siteId_number: { siteId, number: 1 } },
  });
  const otherSite = "other-" + randomUUID();
  try {
    await database.site.create({ data: { id: otherSite, name: "Other university" } });
    await expect(database.site.update({
      where: { id: otherSite }, data: { liveRevisionId: revision.id },
    })).rejects.toMatchObject({ code: "P2003" });
  } finally {
    await database.site.deleteMany({ where: { id: otherSite } });
  }
});
