import "dotenv/config";
import { randomUUID } from "node:crypto";
import { afterAll, afterEach, beforeAll, beforeEach, expect, test } from "vitest";
import {
  createAnnouncementDraft,
  publishAnnouncementRevision,
  readAnnouncementHistory,
  readPublicAnnouncementById,
  readPublicAnnouncements,
  readStaffAnnouncements,
  reviewAnnouncementRevision,
  saveAnnouncementDraft,
  startAnnouncementDraft,
  submitAnnouncementRevision,
  withdrawAnnouncement,
} from "../../src/server/announcements/service";
import { createDatabaseClient } from "../../src/server/database/client";
import { getTestDatabaseUrl } from "../../src/server/database/environment";
import { seedHomepage } from "../../src/server/homepage/seed";

const database = createDatabaseClient(getTestDatabaseUrl(process.env));
let siteId: string;
let editorActor: { id: string; name: string };
let reviewerActor: { id: string; name: string };
const createdUserIds: string[] = [];

beforeAll(async () => {
  let editor = await database.user.findUnique({ where: { role: "EDITOR" } });
  if (!editor) {
    editor = await database.user.create({
      data: { id: randomUUID(), role: "EDITOR", name: "Notice Editor", email: randomUUID() + "@mindspire.example" },
    });
    createdUserIds.push(editor.id);
  }
  let reviewer = await database.user.findUnique({ where: { role: "REVIEWER" } });
  if (!reviewer) {
    reviewer = await database.user.create({
      data: { id: randomUUID(), role: "REVIEWER", name: "Notice Reviewer", email: randomUUID() + "@mindspire.example" },
    });
    createdUserIds.push(reviewer.id);
  }
  editorActor = { id: editor.id, name: editor.name };
  reviewerActor = { id: reviewer.id, name: reviewer.name };
});

beforeEach(async () => {
  siteId = "notice-test-" + randomUUID();
  await seedHomepage(database, siteId);
});

afterEach(async () => {
  await database.$transaction([
    database.announcement.updateMany({ where: { siteId }, data: { liveRevisionId: null } }),
    database.site.updateMany({ where: { id: siteId }, data: { liveRevisionId: null } }),
    database.site.deleteMany({ where: { id: siteId } }),
  ]);
});

afterAll(async () => {
  for (const id of createdUserIds) await database.user.deleteMany({ where: { id } });
  await database.$disconnect();
});

async function publishNotice(title: string, summary: string) {
  const created = await database.$transaction(tx => createAnnouncementDraft(tx, { title, summary }, siteId, editorActor));
  if (created.kind !== "created") throw new Error("Expected draft.");
  await database.$transaction(tx => submitAnnouncementRevision(tx, {
    announcementId: created.announcementId, revisionId: created.revisionId, version: created.version, confirmed: true,
  }, editorActor, siteId));
  await database.$transaction(tx => reviewAnnouncementRevision(tx, {
    announcementId: created.announcementId, revisionId: created.revisionId, version: created.version,
    expectedLiveRevisionId: null, decision: "approve", confirmed: true,
  }, reviewerActor, siteId));
  const published = await database.$transaction(tx => publishAnnouncementRevision(tx, {
    announcementId: created.announcementId, revisionId: created.revisionId, version: created.version,
    expectedLiveRevisionId: null, operationId: randomUUID(), confirmed: true,
  }, reviewerActor, siteId));
  if (published.kind !== "published") throw new Error("Expected published.");
  return { announcementId: created.announcementId, revisionId: created.revisionId };
}

test("announcements follow draft, review, return, approval, explicit publish, up-to-5 live cap, fullContent, and live-edit isolation", async () => {
  expect(await readPublicAnnouncements(database, siteId)).toEqual([]);

  // Create, return with feedback, revise, approve (still private!), then publish.
  const first = await database.$transaction(tx => createAnnouncementDraft(tx, { title: "Library hours", summary: "Open until 8 PM." }, siteId));
  if (first.kind !== "created") throw new Error("Expected draft.");
  expect(await readPublicAnnouncementById(database, first.announcementId, siteId)).toBeNull();

  await database.$transaction(tx => submitAnnouncementRevision(tx, {
    announcementId: first.announcementId, revisionId: first.revisionId, version: first.version, confirmed: true,
  }, editorActor, siteId));

  // Database trigger protects frozen announcement snapshots from edits or reopening.
  await expect(database.announcementRevision.update({
    where: { id: first.revisionId },
    data: { title: "Tampered" },
  })).rejects.toThrow("frozen announcement revision");

  // Self-approval denied.
  expect((await database.$transaction(tx => reviewAnnouncementRevision(tx, {
    announcementId: first.announcementId, revisionId: first.revisionId, version: first.version,
    expectedLiveRevisionId: null, decision: "approve", confirmed: true,
  }, editorActor, siteId))).kind).toBe("forbidden");

  // Reviewer returns with reason.
  expect((await database.$transaction(tx => reviewAnnouncementRevision(tx, {
    announcementId: first.announcementId, revisionId: first.revisionId, version: first.version,
    expectedLiveRevisionId: null, decision: "requestChanges", reason: "Specify weekday schedule.", confirmed: true,
  }, reviewerActor, siteId))).kind).toBe("returned");

  // Editor starts revised draft, edits, submits; Reviewer approves (still not public!) then publishes.
  const revised = await database.$transaction(tx => startAnnouncementDraft(tx, { announcementId: first.announcementId, confirmed: true }, editorActor, siteId));
  if (revised.kind !== "created") throw new Error("Expected revised draft.");
  const saved = await database.$transaction(tx => saveAnnouncementDraft(tx, {
    announcementId: first.announcementId, revisionId: revised.revisionId, version: revised.version,
    title: "Library hours",
    summary: "Open until 8 PM on weekdays.",
    fullContent: '<h2>Weekday Hours</h2><p style="text-align: center;">Study rooms stay open until 8 PM.</p><ul><li>North Hall</li></ul>',
  }, siteId));
  if (saved.kind !== "saved") throw new Error("Expected save.");
  await database.$transaction(tx => submitAnnouncementRevision(tx, {
    announcementId: first.announcementId, revisionId: saved.revisionId, version: saved.version, confirmed: true,
  }, editorActor, siteId));
  await database.$transaction(tx => reviewAnnouncementRevision(tx, {
    announcementId: first.announcementId, revisionId: saved.revisionId, version: saved.version,
    expectedLiveRevisionId: null, decision: "approve", confirmed: true,
  }, reviewerActor, siteId));
  expect(await readPublicAnnouncements(database, siteId)).toEqual([]);
  expect(await readPublicAnnouncementById(database, first.announcementId, siteId)).toBeNull();

  await database.$transaction(tx => publishAnnouncementRevision(tx, {
    announcementId: first.announcementId, revisionId: saved.revisionId, version: saved.version,
    expectedLiveRevisionId: null, operationId: randomUUID(), confirmed: true,
  }, reviewerActor, siteId));
  const liveFirst = await readPublicAnnouncementById(database, first.announcementId, siteId);
  expect(liveFirst?.summary).toBe("Open until 8 PM on weekdays.");
  expect(liveFirst?.fullContent).toContain("<h2>Weekday Hours</h2>");
  expect(liveFirst?.fullContent).toContain("<ul><li>North Hall</li></ul>");

  // Editing a live notice keeps the live version public until replacement is explicitly published.
  const liveEdit = await database.$transaction(tx => startAnnouncementDraft(tx, { announcementId: first.announcementId, confirmed: true }, editorActor, siteId));
  if (liveEdit.kind !== "created") throw new Error("Expected liveEdit draft.");
  await database.$transaction(tx => saveAnnouncementDraft(tx, {
    announcementId: first.announcementId, revisionId: liveEdit.revisionId, version: liveEdit.version,
    title: "Library hours (updated draft)", summary: "Open until 9 PM.",
  }, siteId));
  expect((await readPublicAnnouncementById(database, first.announcementId, siteId))?.title).toBe("Library hours");

  // Publish four more notices (5 total live) -> public list returns all 5 with equal-timestamp ID tie-breaker.
  const second = await publishNotice("Workshop", "Admission requirements workshop.");
  const third = await publishNotice("Campus tour", "Meet guides at the library.");
  const fourth = await publishNotice("Open seminar", "Join a live critical thinking class.");
  const fifth = await publishNotice("Studio showcase", "View student portfolio revisions.");
  const equalTime = new Date("2026-12-16T10:00:00.000Z");
  await database.announcement.updateMany({
    where: { id: { in: [third.announcementId, fourth.announcementId] } },
    data: { publishedAt: equalTime },
  });
  await database.announcement.update({ where: { id: fifth.announcementId }, data: { publishedAt: new Date("2026-12-16T11:00:00.000Z") } });
  await database.announcement.update({ where: { id: second.announcementId }, data: { publishedAt: new Date("2026-12-16T09:00:00.000Z") } });
  await database.announcement.update({ where: { id: first.announcementId }, data: { publishedAt: new Date("2026-12-16T08:00:00.000Z") } });

  const liveFive = await readPublicAnnouncements(database, siteId);
  expect(liveFive).toHaveLength(5);
  const higherId = third.announcementId > fourth.announcementId ? third.announcementId : fourth.announcementId;
  const lowerId = third.announcementId > fourth.announcementId ? fourth.announcementId : third.announcementId;
  expect(liveFive.map(n => n.id)).toEqual([fifth.announcementId, higherId, lowerId, second.announcementId, first.announcementId]);

  // Attempting to create a 6th notice while 5 are running live is blocked with MAX_ACTIVE_ANNOUNCEMENTS.
  const blockedSixth = await database.$transaction(tx =>
    createAnnouncementDraft(tx, { title: "Sixth notice", summary: "Blocked when 5 are live." }, siteId, editorActor),
  );
  expect(blockedSixth).toMatchObject({ kind: "conflict", code: "MAX_ACTIVE_ANNOUNCEMENTS" });
});

test("immediate withdrawal removes a notice publicly, promotes the fourth notice, cancels queued releases and preserves history", async () => {
  const n1 = await publishNotice("Notice 1", "Summary 1");
  const n2 = await publishNotice("Notice 2", "Summary 2");
  const n3 = await publishNotice("Notice 3", "Summary 3");
  const n4 = await publishNotice("Notice 4", "Summary 4");
  await database.announcement.update({ where: { id: n1.announcementId }, data: { publishedAt: new Date("2026-12-16T01:00:00.000Z") } });
  await database.announcement.update({ where: { id: n2.announcementId }, data: { publishedAt: new Date("2026-12-16T02:00:00.000Z") } });
  await database.announcement.update({ where: { id: n3.announcementId }, data: { publishedAt: new Date("2026-12-16T03:00:00.000Z") } });
  await database.announcement.update({ where: { id: n4.announcementId }, data: { publishedAt: new Date("2026-12-16T04:00:00.000Z") } });

  // Queue an approved replacement for Notice 4 before withdrawing Notice 4.
  const queuedDraft = await database.$transaction(tx => startAnnouncementDraft(tx, { announcementId: n4.announcementId, confirmed: true }, editorActor, siteId));
  if (queuedDraft.kind !== "created") throw new Error("Expected queued draft.");
  await database.$transaction(tx => submitAnnouncementRevision(tx, {
    announcementId: n4.announcementId, revisionId: queuedDraft.revisionId, version: queuedDraft.version, confirmed: true,
  }, editorActor, siteId));
  await database.$transaction(tx => reviewAnnouncementRevision(tx, {
    announcementId: n4.announcementId, revisionId: queuedDraft.revisionId, version: queuedDraft.version,
    expectedLiveRevisionId: n4.revisionId, decision: "approve", confirmed: true,
  }, reviewerActor, siteId));

  // Withdraw Notice 4 immediately with required reason.
  const withdrawn = await database.$transaction(tx => withdrawAnnouncement(tx, {
    announcementId: n4.announcementId, expectedLiveRevisionId: n4.revisionId, reason: "Event postponed indefinitely.", confirmed: true,
  }, reviewerActor, siteId));
  expect(withdrawn.kind).toBe("withdrawn");

  // Notice 4 disappears immediately from public listing and direct detail URL; Notice 1 promotes into top 3!
  expect(await readPublicAnnouncementById(database, n4.announcementId, siteId)).toBeNull();
  const afterWithdraw = await readPublicAnnouncements(database, siteId);
  expect(afterWithdraw.map(n => n.id)).toEqual([n3.announcementId, n2.announcementId, n1.announcementId]);

  // Previously queued approved release for Notice 4 was cancelled and CANNOT be replayed/published!
  const staleRelease = await database.$transaction(tx => publishAnnouncementRevision(tx, {
    announcementId: n4.announcementId, revisionId: queuedDraft.revisionId, version: queuedDraft.version,
    expectedLiveRevisionId: n4.revisionId, operationId: randomUUID(), confirmed: true,
  }, reviewerActor, siteId));
  expect(staleRelease.kind).toBe("conflict");

  // History preserves all announcement revisions and withdrawal/replacement events for both roles.
  const staffList = await readStaffAnnouncements(database, siteId);
  const withdrawnItem = staffList.find(item => item.id === n4.announcementId);
  expect(withdrawnItem?.lastWithdrawal?.reason).toBe("Event postponed indefinitely.");

  const history = await readAnnouncementHistory(database, siteId);
  expect(history.revisions.some(r => r.announcementId === n4.announcementId && r.status === "WITHDRAWN")).toBe(true);
  expect(history.revisions.some(r => r.announcementId === n4.announcementId && r.status === "REPLACED")).toBe(true);
  expect(history.events.some(e => e.announcementId === n4.announcementId && e.kind === "CREATED")).toBe(true);
  expect(history.events.some(e => e.announcementId === n4.announcementId && e.kind === "WITHDRAWN" && e.note === "Event postponed indefinitely.")).toBe(true);
  expect(history.events.some(e => e.announcementId === n4.announcementId && e.kind === "REPLACED")).toBe(true);

  // Withdrawing the remaining notices results in an empty public list.
  for (const notice of [n3, n2, n1]) {
    await database.$transaction(tx => withdrawAnnouncement(tx, {
      announcementId: notice.announcementId, expectedLiveRevisionId: notice.revisionId, reason: "Clearing demo notices.", confirmed: true,
    }, reviewerActor, siteId));
  }
  expect(await readPublicAnnouncements(database, siteId)).toEqual([]);
});
