import "dotenv/config";
import { randomUUID } from "node:crypto";
import { afterAll, afterEach, beforeEach, expect, test } from "vitest";
import { createDatabaseClient } from "../../src/server/database/client";
import { getTestDatabaseUrl } from "../../src/server/database/environment";
import { readHeadlineDraft, saveHeadlineDraft } from "../../src/server/homepage/draft";
import { readPublishedHomepage } from "../../src/server/homepage/read";
import { seedHomepage } from "../../src/server/homepage/seed";

const database = createDatabaseClient(getTestDatabaseUrl(process.env));
let siteId: string;

beforeEach(async () => {
  siteId = "draft-test-" + randomUUID();
  await seedHomepage(database, siteId);
});
afterEach(async () => {
  await database.$transaction([
    database.site.updateMany({ where: { id: siteId }, data: { liveRevisionId: null } }),
    database.site.deleteMany({ where: { id: siteId } }),
  ]);
});
afterAll(async () => { await database.$disconnect(); });

async function command(headline = "A new draft headline") {
  const draft = await readHeadlineDraft(database, siteId);
  if (!draft) throw new Error("Missing test draft.");
  return { revisionId: draft.id, version: draft.version, headline };
}
const save = (input: unknown) => database.$transaction(transaction => saveHeadlineDraft(transaction, input, siteId));

test("saving trims the headline, increments its version and preserves the published page", async () => {
  const before = await readPublishedHomepage(database, siteId);
  const original = await readHeadlineDraft(database, siteId);
  const result = await save(await command("  École  José  "));
  expect(result.kind).toBe("saved");
  expect(await readHeadlineDraft(database, siteId)).toMatchObject({ id: original?.id, headline: "École  José", version: 2 });
  expect(await readPublishedHomepage(database, siteId)).toEqual(before);
  const freshConnection = createDatabaseClient(getTestDatabaseUrl(process.env));
  try { expect((await readHeadlineDraft(freshConnection, siteId))?.headline).toBe("École  José"); }
  finally { await freshConnection.$disconnect(); }
});

test("concurrent saves accept one version and return the winner to the stale writer", async () => {
  const input = await command();
  const results = await Promise.all([save({ ...input, headline: "First tab" }), save({ ...input, headline: "Second tab" })]);
  expect(results.filter(result => result.kind === "saved")).toHaveLength(1);
  expect(results.filter(result => result.kind === "conflict")).toHaveLength(1);
  const current = await readHeadlineDraft(database, siteId);
  expect(current?.version).toBe(2);
  expect(results.find(result => result.kind === "conflict")).toMatchObject({ draft: current });
  expect(await save(input)).toMatchObject({ kind: "conflict", draft: current });
});

test("a published revision or an older draft cannot be edited", async () => {
  const input = await command();
  const published = await database.homepageRevision.findFirstOrThrow({ where: { siteId, status: "PUBLISHED" } });
  expect(await save({ ...input, revisionId: published.id })).toMatchObject({ kind: "conflict" });
  await database.homepageRevision.create({ data: { siteId, number: 3, headline: "A replacement draft" } });
  expect(await save(input)).toMatchObject({ kind: "conflict", draft: { headline: "A replacement draft" } });
  expect((await database.homepageRevision.findUniqueOrThrow({ where: { id: input.revisionId } })).version).toBe(1);
});

test("a draft referenced by the live site is never editable", async () => {
  const input = await command();
  await database.site.update({ where: { id: siteId }, data: { liveRevisionId: input.revisionId } });
  expect(await readHeadlineDraft(database, siteId)).toBeNull();
  expect(await save(input)).toEqual({ kind: "conflict", draft: null });
});

test("invalid and cross-site save requests leave data unchanged", async () => {
  const input = await command();
  const before = await readHeadlineDraft(database, siteId);
  expect(await save({ ...input, headline: "a".repeat(101) })).toMatchObject({ kind: "invalid" });
  expect(await save({ ...input, headline: "  " })).toMatchObject({ kind: "invalid" });
  expect(await save({ ...input, siteId: "other" })).toMatchObject({ kind: "invalid" });
  expect(await save({ ...input, revisionId: randomUUID() })).toMatchObject({ kind: "conflict" });
  expect(await readHeadlineDraft(database, siteId)).toEqual(before);
});

test("a later transaction failure rolls back the draft and its version", async () => {
  const before = await readHeadlineDraft(database, siteId);
  const input = await command();
  await expect(database.$transaction(async transaction => {
    expect((await saveHeadlineDraft(transaction, input, siteId)).kind).toBe("saved");
    throw new Error("Simulated transaction failure");
  })).rejects.toThrow("Simulated transaction failure");
  expect(await readHeadlineDraft(database, siteId)).toEqual(before);
});
