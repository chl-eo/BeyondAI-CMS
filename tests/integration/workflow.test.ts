import "dotenv/config";
import { randomUUID } from "node:crypto";
import { afterAll, afterEach, beforeAll, beforeEach, expect, test } from "vitest";
import { DEFAULT_HOMEPAGE_CONTENT } from "../../src/features/homepage/content";
import { createDatabaseClient } from "../../src/server/database/client";
import { getTestDatabaseUrl } from "../../src/server/database/environment";
import { readHeadlineDraft, saveHeadlineDraft, startNewHomepageDraft } from "../../src/server/homepage/draft";
import { readHomepageHistory, restoreHomepageRevision } from "../../src/server/homepage/history";
import { publishHomepageRevision, readReleaseQueue } from "../../src/server/homepage/publish";
import { readPublishedHomepage } from "../../src/server/homepage/read";
import { readReviewQueue, reviewHomepageRevision } from "../../src/server/homepage/review";
import { seedHomepage } from "../../src/server/homepage/seed";
import { submitHomepageRevision } from "../../src/server/homepage/submit";

const database = createDatabaseClient(getTestDatabaseUrl(process.env));
let siteId: string;
let editorActor: { id: string; name: string };
let reviewerActor: { id: string; name: string };
const createdUserIds: string[] = [];

beforeAll(async () => {
  let editor = await database.user.findUnique({ where: { role: "EDITOR" } });
  if (!editor) {
    editor = await database.user.create({
      data: { id: randomUUID(), role: "EDITOR", name: "Workflow Editor", email: randomUUID() + "@mindspire.example" },
    });
    createdUserIds.push(editor.id);
  }
  let reviewer = await database.user.findUnique({ where: { role: "REVIEWER" } });
  if (!reviewer) {
    reviewer = await database.user.create({
      data: { id: randomUUID(), role: "REVIEWER", name: "Workflow Reviewer", email: randomUUID() + "@mindspire.example" },
    });
    createdUserIds.push(reviewer.id);
  }
  editorActor = { id: editor.id, name: editor.name };
  reviewerActor = { id: reviewer.id, name: reviewer.name };
});

beforeEach(async () => {
  siteId = "workflow-test-" + randomUUID();
  await seedHomepage(database, siteId);
});

afterEach(async () => {
  await database.$transaction([
    database.site.updateMany({ where: { id: siteId }, data: { liveRevisionId: null } }),
    database.site.deleteMany({ where: { id: siteId } }),
  ]);
});

afterAll(async () => {
  for (const id of createdUserIds) {
    await database.user.deleteMany({ where: { id } });
  }
  await database.$disconnect();
});

async function liveId() {
  const site = await database.site.findUniqueOrThrow({ where: { id: siteId }, select: { liveRevisionId: true } });
  return site.liveRevisionId;
}

test("reviewer returns a revision with a reason, rejects self-approval, and approves a revised draft without publishing", async () => {
  const liveBefore = await readPublishedHomepage(database, siteId);
  const draftB = (await readHeadlineDraft(database, siteId))!;
  await database.$transaction(tx => saveHeadlineDraft(tx, {
    revisionId: draftB.id, version: draftB.version, headline: "Proposal B headline",
  }, siteId));
  const savedB = (await readHeadlineDraft(database, siteId))!;
  expect((await database.$transaction(tx => submitHomepageRevision(tx, {
    revisionId: savedB.id, version: savedB.version, confirmed: true,
  }, editorActor, siteId))).kind).toBe("submitted");

  const expectedLive = await liveId();

  // Self-approval / self-review by the submitter must be rejected.
  const selfAttempt = await database.$transaction(tx => reviewHomepageRevision(tx, {
    revisionId: savedB.id, version: savedB.version, expectedLiveRevisionId: expectedLive, decision: "approve", confirmed: true,
  }, editorActor, siteId));
  expect(selfAttempt.kind).toBe("forbidden");

  // Missing reason is rejected.
  const blankReason = await database.$transaction(tx => reviewHomepageRevision(tx, {
    revisionId: savedB.id, version: savedB.version, expectedLiveRevisionId: expectedLive, decision: "requestChanges", reason: "  ", confirmed: true,
  }, reviewerActor, siteId));
  expect(blankReason.kind).toBe("invalid");

  // Reviewer returns B with a required reason.
  const returned = await database.$transaction(tx => reviewHomepageRevision(tx, {
    revisionId: savedB.id, version: savedB.version, expectedLiveRevisionId: expectedLive, decision: "requestChanges",
    reason: "Clarify how students test an assumption.", confirmed: true,
  }, reviewerActor, siteId));
  expect(returned).toMatchObject({ kind: "returned", revisionId: savedB.id, reason: "Clarify how students test an assumption." });

  // Returned B cannot be approved afterward.
  const approveB = await database.$transaction(tx => reviewHomepageRevision(tx, {
    revisionId: savedB.id, version: savedB.version, expectedLiveRevisionId: expectedLive, decision: "approve", confirmed: true,
  }, reviewerActor, siteId));
  expect(approveB.kind).toBe("conflict");

  // Editor starts revised draft C, edits and submits.
  const startedC = await database.$transaction(tx => startNewHomepageDraft(tx, { confirmed: true }, editorActor, siteId));
  expect(startedC.kind).toBe("created");
  if (startedC.kind !== "created") throw new Error("Expected new draft C.");
  expect(startedC.draft.id).not.toBe(savedB.id);

  await database.$transaction(tx => saveHeadlineDraft(tx, {
    revisionId: startedC.draft.id, version: startedC.draft.version, headline: "Revised Proposal C headline",
  }, siteId));
  const savedC = (await readHeadlineDraft(database, siteId))!;
  expect((await database.$transaction(tx => submitHomepageRevision(tx, {
    revisionId: savedC.id, version: savedC.version, confirmed: true,
  }, editorActor, siteId))).kind).toBe("submitted");

  const queue = await readReviewQueue(database, siteId);
  expect(queue.pending?.id).toBe(savedC.id);
  expect(queue.diffs.some(d => d.key === "headline" && d.after === "Revised Proposal C headline")).toBe(true);

  // Reviewer approves C; live homepage A stays unchanged!
  const approvedC = await database.$transaction(tx => reviewHomepageRevision(tx, {
    revisionId: savedC.id, version: savedC.version, expectedLiveRevisionId: expectedLive, decision: "approve", confirmed: true,
  }, reviewerActor, siteId));
  expect(approvedC.kind).toBe("approved");
  expect(await readPublishedHomepage(database, siteId)).toEqual(liveBefore);

  const releaseQueue = await readReleaseQueue(database, siteId);
  expect(releaseQueue.approved?.id).toBe(savedC.id);
});

test("replacing a pending review or approval invalidates it so it cannot be approved or published", async () => {
  const draft = (await readHeadlineDraft(database, siteId))!;
  const expectedLive = await liveId();
  await database.$transaction(tx => submitHomepageRevision(tx, {
    revisionId: draft.id, version: draft.version, confirmed: true,
  }, editorActor, siteId));
  await database.$transaction(tx => reviewHomepageRevision(tx, {
    revisionId: draft.id, version: draft.version, expectedLiveRevisionId: expectedLive, decision: "approve", confirmed: true,
  }, reviewerActor, siteId));

  // Starting a replacement draft requires replacePending=true.
  const blockedStart = await database.$transaction(tx => startNewHomepageDraft(tx, { confirmed: true }, editorActor, siteId));
  expect(blockedStart.kind).toBe("conflict");

  const replaced = await database.$transaction(tx => startNewHomepageDraft(tx, { confirmed: true, replacePending: true }, editorActor, siteId));
  expect(replaced.kind).toBe("created");

  // Old approved revision is now REPLACED and cannot be published.
  const stalePublish = await database.$transaction(tx => publishHomepageRevision(tx, {
    revisionId: draft.id, version: draft.version, expectedLiveRevisionId: expectedLive, operationId: randomUUID(), confirmed: true,
  }, reviewerActor, siteId));
  expect(stalePublish.kind).toBe("conflict");
});

test("publication switches the live pointer atomically with distinct events, handles competing releases, replays and rollback", async () => {
  const expectedLive = await liveId();
  const draft = (await readHeadlineDraft(database, siteId))!;
  await database.$transaction(tx => saveHeadlineDraft(tx, {
    revisionId: draft.id, version: draft.version, headline: "Approved and ready for release",
  }, siteId));
  const saved = (await readHeadlineDraft(database, siteId))!;
  await database.$transaction(tx => submitHomepageRevision(tx, {
    revisionId: saved.id, version: saved.version, confirmed: true,
  }, editorActor, siteId));
  await database.$transaction(tx => reviewHomepageRevision(tx, {
    revisionId: saved.id, version: saved.version, expectedLiveRevisionId: expectedLive, decision: "approve", confirmed: true,
  }, reviewerActor, siteId));

  // Failed audit write (invalid actor FK) must roll back both status and liveRevisionId.
  await expect(database.$transaction(tx => publishHomepageRevision(tx, {
    revisionId: saved.id, version: saved.version, expectedLiveRevisionId: expectedLive, operationId: randomUUID(), confirmed: true,
  }, { id: "missing-" + randomUUID(), name: "Missing" }, siteId))).rejects.toThrow();
  expect(await liveId()).toBe(expectedLive);
  expect((await database.homepageRevision.findUniqueOrThrow({ where: { id: saved.id } })).status).toBe("APPROVED");

  // Stale expectedLiveRevisionId is rejected.
  const wrongBase = await database.$transaction(tx => publishHomepageRevision(tx, {
    revisionId: saved.id, version: saved.version, expectedLiveRevisionId: randomUUID(), operationId: randomUUID(), confirmed: true,
  }, reviewerActor, siteId));
  expect(wrongBase.kind).toBe("conflict");

  // Competing simultaneous releases produce exactly one PUBLISHED event.
  const op1 = randomUUID();
  const op2 = randomUUID();
  const [first, second] = await Promise.all([
    database.$transaction(tx => publishHomepageRevision(tx, {
      revisionId: saved.id, version: saved.version, expectedLiveRevisionId: expectedLive, operationId: op1, confirmed: true,
    }, reviewerActor, siteId)),
    database.$transaction(tx => publishHomepageRevision(tx, {
      revisionId: saved.id, version: saved.version, expectedLiveRevisionId: expectedLive, operationId: op2, confirmed: true,
    }, reviewerActor, siteId)),
  ]);
  expect([first.kind, second.kind].sort()).toEqual(["alreadyPublished", "published"]);

  // Replay with the winning operationId is idempotent.
  const replay = await database.$transaction(tx => publishHomepageRevision(tx, {
    revisionId: saved.id, version: saved.version, expectedLiveRevisionId: expectedLive, operationId: first.kind === "published" ? op1 : op2, confirmed: true,
  }, reviewerActor, siteId));
  expect(replay.kind).toBe("alreadyPublished");

  // Separate APPROVED and PUBLISHED events exist; live page shows new headline through a fresh connection.
  const events = await database.homepageEvent.findMany({ where: { revisionId: saved.id }, orderBy: { createdAt: "asc" } });
  expect(events.map(e => e.kind)).toEqual(["SUBMITTED", "APPROVED", "PUBLISHED"]);

  const fresh = createDatabaseClient(getTestDatabaseUrl(process.env));
  try {
    expect((await readPublishedHomepage(fresh, siteId))?.headline).toBe("Approved and ready for release");
  } finally {
    await fresh.$disconnect();
  }
});

test("restoring an earlier revision creates a new draft with its own ID while live content stays unchanged", async () => {
  const originalLiveId = (await liveId())!;
  const draft = (await readHeadlineDraft(database, siteId))!;
  await database.$transaction(tx => saveHeadlineDraft(tx, {
    revisionId: draft.id, version: draft.version, headline: "Release C headline",
  }, siteId));
  const saved = (await readHeadlineDraft(database, siteId))!;
  await database.$transaction(tx => submitHomepageRevision(tx, {
    revisionId: saved.id, version: saved.version, confirmed: true,
  }, editorActor, siteId));
  await database.$transaction(tx => reviewHomepageRevision(tx, {
    revisionId: saved.id, version: saved.version, expectedLiveRevisionId: originalLiveId, decision: "approve", confirmed: true,
  }, reviewerActor, siteId));
  await database.$transaction(tx => publishHomepageRevision(tx, {
    revisionId: saved.id, version: saved.version, expectedLiveRevisionId: originalLiveId, operationId: randomUUID(), confirmed: true,
  }, reviewerActor, siteId));

  // Restore Revision 1 (A) as a new draft.
  const restored = await database.$transaction(tx => restoreHomepageRevision(tx, {
    sourceRevisionId: originalLiveId, confirmed: true,
  }, editorActor, siteId));
  expect(restored.kind).toBe("restored");
  if (restored.kind !== "restored") throw new Error("Expected restored draft.");

  expect(restored.draft.id).not.toBe(originalLiveId);
  expect(restored.draft.id).not.toBe(saved.id);
  expect(restored.draft.headline).toBe("How did you arrive at that conclusion?");
  expect(restored.draft.restoredFromNumber).toBe(1);

  // Release C remains live; source Revision 1 remains intact.
  expect((await readPublishedHomepage(database, siteId))?.headline).toBe("Release C headline");
  const history = await readHomepageHistory(database, siteId);
  expect(history.live?.id).toBe(saved.id);
  expect(history.revisions.map(r => r.number)).toEqual([3, 2, 1]);
  expect(history.events.some(e => e.kind === "RESTORED" && e.revisionNumber === 3)).toBe(true);
});

test("full seven-section snapshot saves, rejects invalid destinations, protects frozen content and reads legacy rows", async () => {
  const draft = (await readHeadlineDraft(database, siteId))!;
  const updatedContent = {
    ...DEFAULT_HOMEPAGE_CONTENT,
    headline: "What question changes the plan?",
    welcomeButtonLabel: "See admissions",
    welcomeButtonDestination: "Admissions" as const,
    evidence: "Students audited three weeks of morning shuttle counts.",
    programCs: "Which edge case breaks this schedule model?",
    campusPhotoAlt: "Students reviewing transit data in a seminar room.",
    portfolioRevision: "Pilot staggered starts for two engineering labs first.",
    admissionsButtonLabel: "Browse programs",
    admissionsButtonDestination: "Programs" as const,
    faqQ1: "How do faculty grade critical thinking?",
  };

  // Invalid destination is rejected before saving.
  const invalid = await database.$transaction(tx => saveHeadlineDraft(tx, {
    revisionId: draft.id,
    version: draft.version,
    headline: updatedContent.headline,
    content: { ...updatedContent, admissionsButtonDestination: "https://external.example" },
  }, siteId));
  expect(invalid).toMatchObject({ kind: "invalid", field: "admissionsButtonDestination", section: "admissions" });

  // Full valid snapshot saves and publishes cleanly.
  const saved = await database.$transaction(tx => saveHeadlineDraft(tx, {
    revisionId: draft.id,
    version: draft.version,
    headline: updatedContent.headline,
    content: updatedContent,
  }, siteId));
  expect(saved.kind).toBe("saved");
  if (saved.kind !== "saved") throw new Error("Expected saved draft.");
  expect(saved.draft.content).toEqual(updatedContent);

  const expectedLive = await liveId();
  await database.$transaction(tx => submitHomepageRevision(tx, {
    revisionId: saved.draft.id, version: saved.draft.version, confirmed: true,
  }, editorActor, siteId));

  // Database trigger blocks mutating content JSON on a frozen revision.
  await expect(database.homepageRevision.update({
    where: { id: saved.draft.id },
    data: { content: { ...updatedContent, evidence: "Tampered" } },
  })).rejects.toThrow("frozen homepage revision");

  await database.$transaction(tx => reviewHomepageRevision(tx, {
    revisionId: saved.draft.id, version: saved.draft.version, expectedLiveRevisionId: expectedLive, decision: "approve", confirmed: true,
  }, reviewerActor, siteId));
  await database.$transaction(tx => publishHomepageRevision(tx, {
    revisionId: saved.draft.id, version: saved.draft.version, expectedLiveRevisionId: expectedLive, operationId: randomUUID(), confirmed: true,
  }, reviewerActor, siteId));

  const published = await readPublishedHomepage(database, siteId);
  expect(published?.content).toEqual(updatedContent);

  // Legacy snapshot with null content normalizes safely with defaults while preserving its headline.
  const legacy = await database.homepageRevision.create({
    data: { siteId, number: 99, status: "PUBLISHED", headline: "Legacy headline only" },
  });
  await database.site.update({ where: { id: siteId }, data: { liveRevisionId: legacy.id } });
  const legacyLive = await readPublishedHomepage(database, siteId);
  expect(legacyLive?.headline).toBe("Legacy headline only");
  expect(legacyLive?.content.welcomeButtonDestination).toBe("Programs");
});
