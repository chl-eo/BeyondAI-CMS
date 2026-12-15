import "dotenv/config";
import { randomUUID } from "node:crypto";
import { afterAll, afterEach, beforeAll, beforeEach, expect, test } from "vitest";
import { createDatabaseClient } from "../../src/server/database/client";
import { getTestDatabaseUrl } from "../../src/server/database/environment";
import { readHeadlineDraft, saveHeadlineDraft } from "../../src/server/homepage/draft";
import { readCurrentHomepageRevision, readHomepagePreview } from "../../src/server/homepage/preview";
import { readPublishedHomepage } from "../../src/server/homepage/read";
import { seedHomepage } from "../../src/server/homepage/seed";
import { submitHomepageRevision, type SubmissionActor } from "../../src/server/homepage/submit";

const database = createDatabaseClient(getTestDatabaseUrl(process.env));
let siteId: string;
let actor: SubmissionActor;
let createdActor = false;

beforeAll(async () => {
  let editor = await database.user.findUnique({ where: { role: "EDITOR" } });
  if (!editor) {
    editor = await database.user.create({ data: { id: randomUUID(), role: "EDITOR", name: "Submission test editor", email: randomUUID() + "@mindspire.example" } });
    createdActor = true;
  }
  actor = { id: editor.id, name: editor.name };
});
beforeEach(async () => { siteId = "submission-test-" + randomUUID(); await seedHomepage(database, siteId); });
afterEach(async () => {
  await database.$transaction([
    database.site.updateMany({ where: { id: siteId }, data: { liveRevisionId: null } }),
    database.site.deleteMany({ where: { id: siteId } }),
  ]);
});
afterAll(async () => { if (createdActor) await database.user.delete({ where: { id: actor.id } }); await database.$disconnect(); });

async function command() {
  const draft = await readHeadlineDraft(database, siteId);
  if (!draft) throw new Error("Missing test draft.");
  return { revisionId: draft.id, version: draft.version, confirmed: true };
}
const submit = (input: unknown, staff = actor) => database.$transaction(transaction => submitHomepageRevision(transaction, input, staff, siteId));

test("preview selects one exact saved version and the actual live revision", async () => {
  const input = await command();
  const preview = await readHomepagePreview(database, input.revisionId, input.version, siteId);
  expect(preview).toMatchObject({ canSubmit: true, revision: { id: input.revisionId, version: 1 }, live: { number: 1, status: "PUBLISHED" } });
  expect(await readHomepagePreview(database, input.revisionId, input.version + 1, siteId)).toBeNull();
  expect(await readHomepagePreview(database, input.revisionId, input.version, "other-site")).toBeNull();
  expect(await readHomepagePreview(database, "invalid", input.version, siteId)).toBeNull();
  const changed = await database.$transaction(transaction => saveHeadlineDraft(transaction, {
    revisionId: input.revisionId, version: input.version, headline: "Different saved content",
  }, siteId));
  expect(changed.kind).toBe("saved");
  expect(await readHomepagePreview(database, input.revisionId, input.version, siteId)).toBeNull();
});

test("submission preserves the saved snapshot, records the actor and leaves the live page unchanged", async () => {
  const input = await command();
  const before = await readHeadlineDraft(database, siteId);
  const live = await readPublishedHomepage(database, siteId);
  const result = await submit(input);
  expect(result).toMatchObject({ kind: "submitted", revisionId: input.revisionId, version: 1, actorName: actor.name });
  expect(await database.homepageEvent.findMany({ where: { revisionId: input.revisionId } })).toMatchObject([
    { actorId: actor.id, actorName: actor.name, revisionVersion: 1, kind: "SUBMITTED" },
  ]);
  const frozen = await database.homepageRevision.findUniqueOrThrow({ where: { id: input.revisionId } });
  expect(frozen).toMatchObject({ headline: before?.headline, status: "IN_REVIEW", version: before?.version });
  expect(frozen.updatedAt.toISOString()).toBe(before?.updatedAt);
  expect(await readHeadlineDraft(database, siteId)).toBeNull();
  expect(await readPublishedHomepage(database, siteId)).toEqual(live);
  expect((await readCurrentHomepageRevision(database, siteId))?.submission?.actorName).toBe(actor.name);
  const preview = await readHomepagePreview(database, input.revisionId, input.version, siteId);
  expect(preview).toMatchObject({ canSubmit: false, revision: { status: "IN_REVIEW", headline: before?.headline } });
  const fresh = createDatabaseClient(getTestDatabaseUrl(process.env));
  try { expect((await readHomepagePreview(fresh, input.revisionId, input.version, siteId))?.revision.status).toBe("IN_REVIEW"); }
  finally { await fresh.$disconnect(); }
});

test("concurrent and repeated submissions record exactly one decision", async () => {
  const input = await command();
  const results = await Promise.all([submit(input), submit(input)]);
  expect(results.map(result => result.kind).sort()).toEqual(["alreadySubmitted", "submitted"]);
  const retry = await submit(input);
  expect(retry.kind).toBe("alreadySubmitted");
  expect(await database.homepageEvent.count({ where: { revisionId: input.revisionId } })).toBe(1);
  if (results[0].kind === "submitted" && retry.kind === "alreadySubmitted") expect(retry.submittedAt).toBe(results[0].submittedAt);
});

test("a save racing submission cannot change the snapshot that entered review", async () => {
  const input = await command();
  const [saved, submitted] = await Promise.all([
    database.$transaction(transaction => saveHeadlineDraft(transaction, { revisionId: input.revisionId, version: input.version, headline: "A competing saved headline" }, siteId)),
    submit(input),
  ]);
  if (submitted.kind === "submitted") {
    expect(saved.kind).toBe("conflict");
    expect((await readHomepagePreview(database, input.revisionId, input.version, siteId))?.revision.headline).toBe("How did you reach that conclusion?");
  } else {
    expect(submitted.kind).toBe("conflict");
    expect(saved.kind).toBe("saved");
    expect(await database.homepageEvent.count({ where: { revisionId: input.revisionId } })).toBe(0);
  }
});

test("stale, replaced and published revisions cannot be submitted", async () => {
  const input = await command();
  await database.$transaction(transaction => saveHeadlineDraft(transaction, { revisionId: input.revisionId, version: input.version, headline: "A newer saved version" }, siteId));
  expect((await submit(input)).kind).toBe("conflict");
  expect(await readHomepagePreview(database, input.revisionId, input.version, siteId)).toBeNull();
  const current = await command();
  await database.homepageRevision.create({ data: { siteId, number: 3, headline: "A replacement draft" } });
  expect((await submit(current)).kind).toBe("conflict");
  const published = await database.homepageRevision.findFirstOrThrow({ where: { siteId, status: "PUBLISHED" } });
  expect((await submit({ revisionId: published.id, version: published.version, confirmed: true })).kind).toBe("conflict");
  expect(await database.homepageEvent.count({ where: { revision: { siteId } } })).toBe(0);
});

test("failed audit writes roll back the revision transition", async () => {
  const input = await command();
  await expect(submit(input, { id: "missing-" + randomUUID(), name: "Missing actor" })).rejects.toThrow();
  expect((await readHeadlineDraft(database, siteId))?.id).toBe(input.revisionId);
  expect(await database.homepageEvent.count({ where: { revisionId: input.revisionId } })).toBe(0);
});

test("database guards prevent edits and reopening of frozen snapshots", async () => {
  const input = await command();
  await submit(input);
  for (const data of [{ headline: "A forbidden edit" }, { version: 2 }, { status: "DRAFT" as const }]) {
    await expect(database.homepageRevision.update({ where: { id: input.revisionId }, data })).rejects.toThrow("frozen homepage revision");
  }
  expect((await database.$transaction(transaction => saveHeadlineDraft(transaction, {
    revisionId: input.revisionId, version: input.version, headline: "An editor retry",
  }, siteId))).kind).toBe("conflict");
});

test("a later transaction failure restores both state and audit history", async () => {
  const input = await command();
  await expect(database.$transaction(async transaction => {
    expect((await submitHomepageRevision(transaction, input, actor, siteId)).kind).toBe("submitted");
    throw new Error("Simulated failure");
  })).rejects.toThrow("Simulated failure");
  expect((await readHeadlineDraft(database, siteId))?.id).toBe(input.revisionId);
  expect(await database.homepageEvent.count({ where: { revisionId: input.revisionId } })).toBe(0);
});

test("an in-review revision remains private even behind an invalid live reference", async () => {
  const input = await command();
  await submit(input);
  await database.site.update({ where: { id: siteId }, data: { liveRevisionId: input.revisionId } });
  expect(await readPublishedHomepage(database, siteId)).toBeNull();
});
