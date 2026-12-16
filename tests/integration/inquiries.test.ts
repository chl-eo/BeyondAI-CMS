import "dotenv/config";
import { randomBytes, randomUUID } from "node:crypto";
import { afterAll, afterEach, beforeEach, expect, test } from "vitest";
import { createStaffAuth } from "../../src/server/auth/config";
import { handleStaffAuth } from "../../src/server/auth/handler";
import { createDatabaseClient } from "../../src/server/database/client";
import { getTestDatabaseUrl } from "../../src/server/database/environment";
import { seedHomepage } from "../../src/server/homepage/seed";
import { handlePublicInquirySubmit } from "../../src/server/inquiries/handler";
import { createInboxStore, readInquiryDetail, readInquiryList, resetDemoInquiries } from "../../src/server/inquiries/inbox";
import { handleStaffInquiryDetail, handleStaffInquiryList } from "../../src/server/inquiries/inbox-handler";
import { createInquiryStore, submitPublicInquiry } from "../../src/server/inquiries/service";

const database = createDatabaseClient(getTestDatabaseUrl(process.env));
const origin = "http://127.0.0.1:3100";
let siteId: string;

beforeEach(async () => {
  siteId = "inquiry-test-" + randomUUID();
  await seedHomepage(database, siteId);
});

afterEach(async () => {
  await database.$transaction([
    database.rateLimit.deleteMany({ where: { key: `inquiry:${siteId}` } }),
    database.site.updateMany({ where: { id: siteId }, data: { liveRevisionId: null } }),
    database.site.deleteMany({ where: { id: siteId } }),
  ]);
});

afterAll(async () => {
  await database.$disconnect();
});

test("inquiry API stores one private record, deduplicates retries, reveals no private fields and enforces origin and size limits", async () => {
  const store = createInquiryStore(database, siteId);
  const submissionId = randomUUID();
  const payload = {
    topic: "Computer Science",
    email: "prospective@example.com",
    message: "What prerequisite courses are expected for first-year studios?",
    submissionId,
  };

  // Untrusted origin, malformed JSON, wrong media type, oversized payload and unknown topic are rejected.
  expect((await handlePublicInquirySubmit(new Request(origin + "/api/inquiries", {
    method: "POST", headers: { origin: "https://untrusted.example", "content-type": "application/json" }, body: JSON.stringify(payload),
  }), origin, store)).status).toBe(403);
  expect((await handlePublicInquirySubmit(new Request(origin + "/api/inquiries", {
    method: "POST", headers: { origin, "content-type": "text/plain" }, body: JSON.stringify(payload),
  }), origin, store)).status).toBe(415);
  expect((await handlePublicInquirySubmit(new Request(origin + "/api/inquiries", {
    method: "POST", headers: { origin, "content-type": "application/json" }, body: "x".repeat(4097),
  }), origin, store)).status).toBe(413);
  expect((await handlePublicInquirySubmit(new Request(origin + "/api/inquiries", {
    method: "POST", headers: { origin, "content-type": "application/json" }, body: JSON.stringify({ ...payload, topic: "Other" }),
  }), origin, store)).status).toBe(400);

  // Valid submission succeeds with 201 and reveals NO private fields in the response.
  const first = await handlePublicInquirySubmit(new Request(origin + "/api/inquiries", {
    method: "POST", headers: { origin, "content-type": "application/json" }, body: JSON.stringify(payload),
  }), origin, store);
  expect(first.status).toBe(201);
  expect(first.headers.get("cache-control")).toBe("private, no-store");
  const firstText = await first.text();
  expect(JSON.parse(firstText)).toEqual({ status: "received" });
  expect(firstText).not.toContain("prospective@example.com");
  expect(firstText).not.toContain("prerequisite");

  // Retry with the same submissionId OR identical content creates NO duplicate record.
  const retrySameId = await handlePublicInquirySubmit(new Request(origin + "/api/inquiries", {
    method: "POST", headers: { origin, "content-type": "application/json" }, body: JSON.stringify(payload),
  }), origin, store);
  expect(retrySameId.status).toBe(200);
  expect(await retrySameId.json()).toEqual({ status: "received", duplicate: true });

  const retrySameContent = await handlePublicInquirySubmit(new Request(origin + "/api/inquiries", {
    method: "POST", headers: { origin, "content-type": "application/json" },
    body: JSON.stringify({ ...payload, submissionId: randomUUID() }),
  }), origin, store);
  expect(retrySameContent.status).toBe(200);
  expect(await retrySameContent.json()).toEqual({ status: "received", duplicate: true });

  const stored = await database.inquiry.findMany({ where: { siteId } });
  expect(stored).toHaveLength(1);
  expect(stored[0]).toMatchObject({
    topic: "Computer Science",
    replyEmail: "prospective@example.com",
    handled: false,
  });
});

test("rapid distinct inquiries are throttled in database storage", async () => {
  const baseTime = new Date("2026-12-16T06:00:00.000Z");
  for (let index = 0; index < 3; index++) {
    const res = await database.$transaction(tx => submitPublicInquiry(tx, {
      topic: "Admissions",
      email: `user${index}@example.com`,
      message: `Question number ${index}`,
    }, { siteId, now: baseTime, rateLimitMax: 3 }));
    expect(res.kind).toBe("created");
  }
  const blocked = await database.$transaction(tx => submitPublicInquiry(tx, {
    topic: "Admissions",
    email: "user4@example.com",
    message: "Fourth distinct question in the same minute",
  }, { siteId, now: baseTime, rateLimitMax: 3 }));
  expect(blocked.kind).toBe("rateLimited");
  expect(await database.inquiry.count({ where: { siteId } })).toBe(3);
});

test("private inbox restricts access to editor only, omits private fields from list, preserves New on read, toggles handled and supports demo reset", async () => {
  await database.$transaction(tx => submitPublicInquiry(tx, {
    topic: "Business",
    email: "family-demo@example.com",
    message: "How does the business capstone evaluate assumptions?",
  }, { siteId }));

  const list = await readInquiryList(database, siteId);
  expect(list).toHaveLength(1);
  expect("replyEmail" in list[0]).toBe(false);
  expect("message" in list[0]).toBe(false);
  expect(list[0].handled).toBe(false);

  const detail = await readInquiryDetail(database, list[0].id, siteId);
  expect(detail).toMatchObject({
    topic: "Business",
    replyEmail: "family-demo@example.com",
    handled: false,
  });

  // Verify real session role isolation: anonymous 401, reviewer 403, editor 200.
  const editorPassword = randomBytes(24).toString("hex");
  const reviewerPassword = randomBytes(24).toString("hex");
  const { hashPassword } = await import("better-auth/crypto");

  await database.$transaction(async tx => {
    await tx.user.deleteMany();
    const editorId = randomUUID();
    const reviewerId = randomUUID();
    await tx.user.create({ data: { id: editorId, name: "Inbox Editor", email: "inbox-ed@mindspire.example", role: "EDITOR" } });
    await tx.account.create({ data: { id: randomUUID(), userId: editorId, accountId: editorId, providerId: "credential", password: await hashPassword(editorPassword) } });
    await tx.user.create({ data: { id: reviewerId, name: "Inbox Reviewer", email: "inbox-rev@mindspire.example", role: "REVIEWER" } });
    await tx.account.create({ data: { id: randomUUID(), userId: reviewerId, accountId: reviewerId, providerId: "credential", password: await hashPassword(reviewerPassword) } });

    const auth = createStaffAuth(tx, { baseURL: origin, secret: randomBytes(32).toString("hex") });
    const signIn = async (email: string, password: string) => {
      const response = await handleStaffAuth(auth, new Request(origin + "/api/auth/sign-in/email", {
        method: "POST",
        headers: { origin, "content-type": "application/json" },
        body: JSON.stringify({ email, password }),
      }), origin);
      return (response.headers.get("set-cookie") || "").split(";")[0];
    };
    const editorCookie = await signIn("inbox-ed@mindspire.example", editorPassword);
    const reviewerCookie = await signIn("inbox-rev@mindspire.example", reviewerPassword);
    const store = createInboxStore(tx as unknown as typeof database, siteId);

    // Anonymous denied (401), Reviewer denied (403) on list, detail and status update.
    expect((await handleStaffInquiryList(auth, new Request(origin + "/api/staff/inquiries"), store)).status).toBe(401);
    expect((await handleStaffInquiryList(auth, new Request(origin + "/api/staff/inquiries", { headers: { cookie: reviewerCookie } }), store)).status).toBe(403);
    expect((await handleStaffInquiryDetail(auth, new Request(origin + "/api/staff/inquiries/" + list[0].id, { headers: { cookie: reviewerCookie } }), origin, list[0].id, store)).status).toBe(403);
    expect((await handleStaffInquiryDetail(auth, new Request(origin + "/api/staff/inquiries/" + list[0].id, {
      method: "POST", headers: { origin, cookie: reviewerCookie, "content-type": "application/json" }, body: JSON.stringify({ handled: true }),
    }), origin, list[0].id, store)).status).toBe(403);

    // Editor reads list & detail, marks handled, then reopens (untrusted origin rejected with 403).
    const edList = await handleStaffInquiryList(auth, new Request(origin + "/api/staff/inquiries", { headers: { cookie: editorCookie } }), store);
    expect(edList.status).toBe(200);
    expect(edList.headers.get("cache-control")).toBe("private, no-store");
    expect(await edList.text()).not.toContain("family-demo@example.com");

    const edDetail = await handleStaffInquiryDetail(auth, new Request(origin + "/api/staff/inquiries/" + list[0].id, { headers: { cookie: editorCookie } }), origin, list[0].id, store);
    expect(edDetail.status).toBe(200);
    expect((await edDetail.json()).inquiry.handled).toBe(false);

    expect((await handleStaffInquiryDetail(auth, new Request(origin + "/api/staff/inquiries/" + list[0].id, {
      method: "POST", headers: { origin: "https://untrusted.example", cookie: editorCookie, "content-type": "application/json" }, body: JSON.stringify({ handled: true }),
    }), origin, list[0].id, store)).status).toBe(403);

    const marked = await handleStaffInquiryDetail(auth, new Request(origin + "/api/staff/inquiries/" + list[0].id, {
      method: "POST", headers: { origin, cookie: editorCookie, "content-type": "application/json" }, body: JSON.stringify({ handled: true }),
    }), origin, list[0].id, store);
    expect(marked.status).toBe(200);
    expect((await marked.json()).inquiry.handled).toBe(true);

    const reopened = await handleStaffInquiryDetail(auth, new Request(origin + "/api/staff/inquiries/" + list[0].id, {
      method: "POST", headers: { origin, cookie: editorCookie, "content-type": "application/json" }, body: JSON.stringify({ handled: false }),
    }), origin, list[0].id, store);
    expect(reopened.status).toBe(200);
    expect((await reopened.json()).inquiry.handled).toBe(false);

    throw new Error("ROLLBACK_USERS");
  }).catch(error => {
    if (!(error instanceof Error) || error.message !== "ROLLBACK_USERS") throw error;
  });

  // Safe demo reset clears inquiries for this site without touching homepage revisions.
  expect(await resetDemoInquiries(database, siteId)).toBe(1);
  expect(await readInquiryList(database, siteId)).toEqual([]);
  expect(await database.homepageRevision.count({ where: { siteId } })).toBeGreaterThan(0);
});
