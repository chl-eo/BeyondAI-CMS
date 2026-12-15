import "dotenv/config";
import { randomBytes, randomUUID } from "node:crypto";
import { afterAll, expect, test } from "vitest";
import type { Prisma } from "../../src/generated/prisma/client";
import { createDatabaseClient } from "../../src/server/database/client";
import { getTestDatabaseUrl } from "../../src/server/database/environment";
import { createStaffAuth } from "../../src/server/auth/config";
import { authorizeStaff } from "../../src/server/auth/authorize";
import { handleStaffAuth } from "../../src/server/auth/handler";
import { provisionStaff, type StaffCredential } from "../../src/server/auth/provision";
import { readHomepageDrafts } from "../../src/server/staff/dashboard";
import { readHeadlineDraft, saveHeadlineDraft, startNewHomepageDraft } from "../../src/server/homepage/draft";
import { handleHeadlineDraft, handleStartDraft } from "../../src/server/homepage/handler";
import { restoreHomepageRevision } from "../../src/server/homepage/history";
import { readHomepagePreview } from "../../src/server/homepage/preview";
import { publishHomepageRevision } from "../../src/server/homepage/publish";
import { reviewHomepageRevision } from "../../src/server/homepage/review";
import { handleHomepagePreview, handleHomepagePublish, handleHomepageRestore, handleHomepageReview, handleHomepageSubmission } from "../../src/server/homepage/review-handler";
import { submitHomepageRevision } from "../../src/server/homepage/submit";

const database = createDatabaseClient(getTestDatabaseUrl(process.env));
const origin = "http://127.0.0.1:3100";
const credentials: StaffCredential[] = [
  { role: "EDITOR", name: "Test Editor", email: "editor@mindspire.example", password: randomBytes(24).toString("hex") },
  { role: "REVIEWER", name: "Test Reviewer", email: "reviewer@mindspire.example", password: randomBytes(24).toString("hex") },
];

type TestAuth = ReturnType<typeof createStaffAuth>;
async function withAuth(run: (auth: TestAuth, transaction: Prisma.TransactionClient, newAuth: () => TestAuth) => Promise<void>) {
  const rollback = new Error("Roll back authentication fixtures.");
  try {
    await database.$transaction(async transaction => {
      // Fixture changes are rolled back, including any pre-existing test accounts.
      await transaction.user.deleteMany();
      await transaction.rateLimit.deleteMany();
      for (const credential of credentials) {
        const { hashPassword } = await import("better-auth/crypto");
        const id = randomBytes(16).toString("hex");
        await transaction.user.create({
          data: {
            id, name: credential.name, email: credential.email, emailVerified: true, role: credential.role,
            accounts: { create: {
              id: randomBytes(16).toString("hex"), providerId: "credential", accountId: id,
              password: await hashPassword(credential.password),
            } },
          },
        });
      }
      const secret = randomBytes(32).toString("hex");
      const newAuth = () => createStaffAuth(transaction, { baseURL: origin, secret });
      await run(newAuth(), transaction, newAuth);
      throw rollback;
    }, { timeout: 30_000 });
  } catch (error) {
    if (error !== rollback) throw error;
  }
}

function request(auth: TestAuth, path: string, body?: object, cookie = "", requestOrigin = origin) {
  const headers = new Headers({ origin: requestOrigin });
  if (cookie) headers.set("cookie", cookie);
  if (body) headers.set("content-type", "application/json");
  return handleStaffAuth(auth, new Request(origin + "/api/auth/" + path, {
    method: body ? "POST" : "GET", headers,
    body: body ? JSON.stringify(body) : undefined,
  }), origin);
}

function cookie(response: Response) {
  return response.headers.getSetCookie().map(value => value.split(";")[0]).join("; ");
}

afterAll(async () => { await database.$disconnect(); });

test("both staff roles can sign in and sign out revokes the saved session", async () => {
  await withAuth(async auth => {
    for (const account of credentials) {
      const response = await request(auth, "sign-in/email", {
        email: account.email, password: account.password,
      });
      expect(response.status).toBe(200);
      expect(response.headers.get("set-cookie")).toMatch(/httponly/i);
      const savedCookie = cookie(response);
      const session = await request(auth, "get-session", undefined, savedCookie);
      expect((await session.json()).user.role).toBe(account.role);
      expect((await request(auth, "sign-out", {}, savedCookie)).status).toBe(200);
      expect(await (await request(auth, "get-session", undefined, savedCookie)).json()).toBeNull();
    }
  });
});

test("incorrect and unknown accounts return the same generic failure", async () => {
  await withAuth(async auth => {
    const incorrect = await request(auth, "sign-in/email", {
      email: credentials[0].email, password: "a-wrong-password",
    });
    const unknown = await request(auth, "sign-in/email", {
      email: "unknown@mindspire.example", password: "a-wrong-password",
    });
    expect(incorrect.status).toBe(401);
    expect(unknown.status).toBe(401);
    expect(await incorrect.json()).toEqual(await unknown.json());
  });
});

test("public registration and untrusted-origin writes are rejected", async () => {
  await withAuth(async auth => {
    const signup = await request(auth, "sign-up/email", {
      name: "Uninvited", email: "unknown@mindspire.example", password: "a-long-enough-password",
    });
    expect(signup.status).toBe(403);
    const signedIn = await request(auth, "sign-in/email", {
      email: credentials[0].email, password: credentials[0].password,
    });
    const savedCookie = cookie(signedIn);
    for (const forgedOrigin of ["https://untrusted.example", ""]) {
      expect((await request(auth, "sign-out", {}, savedCookie, forgedOrigin)).status).toBe(403);
    }
    expect((await (await request(auth, "get-session", undefined, savedCookie)).json()).user.role).toBe("EDITOR");
  });
});

test("rate limiting persists across auth instances and ignores client proxy headers", async () => {
  await withAuth(async (_auth, _transaction, newAuth) => {
    for (let attempt = 0; attempt < 10; attempt++) {
      expect((await request(newAuth(), "sign-in/email", {
        email: "unknown@mindspire.example", password: "a-wrong-password",
      })).status).toBe(401);
    }
    const response = await handleStaffAuth(newAuth(), new Request(origin + "/api/auth/sign-in/email", {
      method: "POST",
      headers: { origin, "content-type": "application/json", "x-forwarded-for": "203.0.113.42" },
      body: JSON.stringify({ email: credentials[0].email, password: credentials[0].password }),
    }), origin);
    expect(response.status).toBe(429);
    expect(response.headers.get("x-retry-after")).not.toBeNull();
  });
});

test("expired sessions are denied", async () => {
  await withAuth(async (auth, transaction) => {
    const signedIn = await request(auth, "sign-in/email", {
      email: credentials[0].email, password: credentials[0].password,
    });
    expect(signedIn.status).toBe(200);
    await transaction.session.updateMany({ data: { expiresAt: new Date(0) } });
    expect(await (await request(auth, "get-session", undefined, cookie(signedIn))).json()).toBeNull();
    await expect(authorizeStaff(auth, new Headers({ cookie: cookie(signedIn) }), "workspace", "read"))
      .rejects.toMatchObject({ status: 401 });
  });
});

test("server authorization protects private reads without a navigation menu", async () => {
  await withAuth(async (auth, transaction) => {
    const siteId = "private-read-" + randomBytes(12).toString("hex");
    await transaction.site.create({ data: {
      id: siteId, name: "Private read test",
      homepageRevisions: { create: { number: 1, headline: "Private draft" } },
    } });
    await expect(authorizeStaff(auth, new Headers(), "editorDashboard", "read"))
      .rejects.toMatchObject({ status: 401 });
    for (const account of credentials) {
      const signedIn = await request(auth, "sign-in/email", {
        email: account.email, password: account.password,
      });
      expect(signedIn.status).toBe(200);
      const headers = new Headers({ cookie: cookie(signedIn) });
      const own = account.role === "EDITOR" ? "editorDashboard" : "reviewerDashboard";
      const other = account.role === "EDITOR" ? "reviewerDashboard" : "editorDashboard";
      expect((await authorizeStaff(auth, headers, own, "read")).user.role).toBe(account.role);
      await expect(authorizeStaff(auth, headers, other, "read")).rejects.toMatchObject({ status: 403 });
      const readEditorWork = async () => {
        await authorizeStaff(auth, headers, "editorDashboard", "read");
        return readHomepageDrafts(transaction, siteId);
      };
      if (account.role === "EDITOR") {
        expect((await readEditorWork()).map(draft => draft.headline)).toEqual(["Private draft"]);
      } else {
        await expect(readEditorWork()).rejects.toMatchObject({ status: 403 });
        await expect(authorizeStaff(auth, headers, "inquiries", "read")).rejects.toMatchObject({ status: 403 });
      }
      await request(auth, "sign-out", {}, cookie(signedIn));
      await expect(authorizeStaff(auth, headers, "workspace", "read"))
        .rejects.toMatchObject({ status: 401 });
    }
  });
});

test("denied server operations leave stored content unchanged", async () => {
  await withAuth(async (auth, transaction) => {
    const siteId = "permission-test-" + randomBytes(12).toString("hex");
    await transaction.site.create({ data: { id: siteId, name: "Permission test" } });
    for (const account of credentials) {
      const signedIn = await request(auth, "sign-in/email", {
        email: account.email, password: account.password,
      });
      expect(signedIn.status).toBe(200);
      const headers = new Headers({ cookie: cookie(signedIn) });
      const forbiddenWrite = async () => {
        if (account.role === "EDITOR") {
          await authorizeStaff(auth, headers, "reviews", "approve");
        } else {
          await authorizeStaff(auth, headers, "homepage", "edit");
        }
        return transaction.site.update({ where: { id: siteId }, data: { name: "Unauthorized change" } });
      };
      await expect(forbiddenWrite()).rejects.toMatchObject({ status: 403 });
      expect((await transaction.site.findUniqueOrThrow({ where: { id: siteId } })).name).toBe("Permission test");
    }
  });
});

test("provisioning rejects incomplete account sets", async () => {
  await expect(provisionStaff(database, [credentials[0]])).rejects.toThrow("two distinct");
});

async function draftFixture(transaction: Prisma.TransactionClient) {
  const siteId = "draft-api-" + randomBytes(12).toString("hex");
  await transaction.site.create({ data: {
    id: siteId, name: "Draft API test", homepageRevisions: { create: { number: 1, headline: "Original draft" } },
  } });
  const draft = await readHeadlineDraft(transaction, siteId);
  if (!draft) throw new Error("Missing API test draft.");
  return {
    siteId,
    input: { revisionId: draft.id, version: draft.version, headline: "A changed headline" },
    store: {
      read: () => readHeadlineDraft(transaction, siteId),
      save: (input: unknown) => saveHeadlineDraft(transaction, input, siteId),
    },
  };
}

test("draft API denies anonymous, reviewer, expired and revoked reads and writes", async () => {
  await withAuth(async (auth, transaction) => {
    const { store, input } = await draftFixture(transaction);
    const api = (savedCookie: string, method = "GET") => handleHeadlineDraft(auth, new Request(origin + "/api/staff/homepage/draft", {
      method, headers: { origin, cookie: savedCookie, "content-type": "application/json" },
      body: method === "POST" ? JSON.stringify(input) : undefined,
    }), origin, store);
    for (const method of ["GET", "POST"]) expect((await api("", method)).status).toBe(401);
    for (const account of credentials) {
      const signedIn = await request(auth, "sign-in/email", { email: account.email, password: account.password });
      expect(signedIn.status).toBe(200);
      const savedCookie = cookie(signedIn);
      if (account.role === "REVIEWER") {
        for (const method of ["GET", "POST"]) {
          const response = await api(savedCookie, method);
          expect(response.status).toBe(403);
          expect(await response.text()).not.toContain("Original draft");
          expect(response.headers.get("cache-control")).toContain("no-store");
        }
      } else {
        await request(auth, "sign-out", {}, savedCookie);
        expect((await api(savedCookie, "POST")).status).toBe(401);
        const replacement = await request(auth, "sign-in/email", { email: account.email, password: account.password });
        await transaction.session.updateMany({ data: { expiresAt: new Date(0) } });
        expect((await api(cookie(replacement), "POST")).status).toBe(401);
      }
    }
    expect((await store.read())?.headline).toBe("Original draft");
  });
});

test("draft API enforces origins, bounded JSON, field validation and stale versions", async () => {
  await withAuth(async (auth, transaction) => {
    const { store, input } = await draftFixture(transaction);
    const signedIn = await request(auth, "sign-in/email", { email: credentials[0].email, password: credentials[0].password });
    expect(signedIn.status).toBe(200);
    const savedCookie = cookie(signedIn);
    const api = (body: string, requestOrigin = origin, contentType = "application/json") => handleHeadlineDraft(auth, new Request(origin + "/api/staff/homepage/draft", {
      method: "POST", headers: { origin: requestOrigin, cookie: savedCookie, "content-type": contentType }, body,
    }), origin, store);
    for (const untrusted of ["", "https://untrusted.example"]) {
      expect((await api(JSON.stringify(input), untrusted)).status).toBe(403);
    }
    expect((await api(JSON.stringify(input), origin, "text/plain")).status).toBe(415);
    expect((await api("{")).status).toBe(400);
    expect((await api("x".repeat(16385))).status).toBe(413);
    expect((await api(JSON.stringify({ ...input, headline: " " }))).status).toBe(400);
    expect((await api(JSON.stringify({ ...input, headline: "a".repeat(101) }))).status).toBe(400);
    expect((await api(JSON.stringify({ ...input, status: "PUBLISHED" }))).status).toBe(400);
    expect((await store.read())?.headline).toBe("Original draft");
    const saved = await api(JSON.stringify(input));
    expect(saved.status).toBe(200);
    expect(saved.headers.get("cache-control")).toBe("private, no-store");
    expect((await saved.json()).draft).toMatchObject({ headline: input.headline, version: 2 });
    const stale = await api(JSON.stringify({ ...input, headline: "A stale overwrite" }));
    expect(stale.status).toBe(409);
    expect((await stale.json()).draft.headline).toBe(input.headline);
    expect((await store.read())?.headline).toBe(input.headline);
  });
});

test("private previews require an active staff session and only editors can submit", async () => {
  await withAuth(async (auth, transaction) => {
    const { siteId, input } = await draftFixture(transaction);
    const value = { revisionId: input.revisionId, version: input.version, confirmed: true };
    const store = { submit: (body: unknown, actor: { id: string; name: string }) => submitHomepageRevision(transaction, body, actor, siteId) };
    const read = (savedCookie: string) => handleHomepagePreview(auth, new Request(origin + "/api/staff/homepage/preview/" + input.revisionId, {
      headers: { cookie: savedCookie },
    }), () => readHomepagePreview(transaction, input.revisionId, input.version, siteId));
    const submit = (savedCookie: string) => handleHomepageSubmission(auth, new Request(origin + "/api/staff/homepage/submit", {
      method: "POST", headers: { origin, cookie: savedCookie, "content-type": "application/json" }, body: JSON.stringify(value),
    }), origin, store);
    for (const response of [await read(""), await submit("")]) {
      expect(response.status).toBe(401);
      expect(await response.text()).not.toContain("Original draft");
      expect(response.headers.get("cache-control")).toBe("private, no-store");
    }
    for (const account of credentials) {
      const signedIn = await request(auth, "sign-in/email", { email: account.email, password: account.password });
      const savedCookie = cookie(signedIn);
      const preview = await read(savedCookie);
      expect(preview.status).toBe(200);
      expect((await preview.json()).preview.revision.headline).toBe("Original draft");
      const decision = await submit(savedCookie);
      expect(decision.status).toBe(account.role === "EDITOR" ? 200 : 403);
      await request(auth, "sign-out", {}, savedCookie);
      expect((await read(savedCookie)).status).toBe(401);
      expect((await submit(savedCookie)).status).toBe(401);
    }
    const [event] = await transaction.homepageEvent.findMany({ where: { revisionId: input.revisionId } });
    expect(event.actorName).toBe(credentials[0].name);
    expect(event.revisionVersion).toBe(input.version);
  });
});

test("submission rejects forged, malformed and stale requests and records one trusted actor", async () => {
  await withAuth(async (auth, transaction) => {
    const { siteId, input } = await draftFixture(transaction);
    const value = { revisionId: input.revisionId, version: input.version, confirmed: true };
    const signedIn = await request(auth, "sign-in/email", { email: credentials[0].email, password: credentials[0].password });
    const savedCookie = cookie(signedIn);
    const store = { submit: (body: unknown, actor: { id: string; name: string }) => submitHomepageRevision(transaction, body, actor, siteId) };
    const submit = (body: string, requestOrigin = origin, contentType = "application/json") => handleHomepageSubmission(auth, new Request(origin + "/api/staff/homepage/submit", {
      method: "POST", headers: { origin: requestOrigin, cookie: savedCookie, "content-type": contentType }, body,
    }), origin, store);
    for (const forgedOrigin of ["", "https://untrusted.example"]) expect((await submit(JSON.stringify(value), forgedOrigin)).status).toBe(403);
    expect((await submit("{")).status).toBe(400);
    expect((await submit("x".repeat(4097))).status).toBe(413);
    expect((await submit(JSON.stringify(value), origin, "text/plain")).status).toBe(415);
    expect((await submit(JSON.stringify({ ...value, confirmed: false }))).status).toBe(400);
    expect((await submit(JSON.stringify({ ...value, actorName: "An injected actor" }))).status).toBe(400);
    expect((await submit(JSON.stringify({ ...value, version: value.version + 1 }))).status).toBe(409);
    expect(await transaction.homepageEvent.count({ where: { revisionId: input.revisionId } })).toBe(0);
    const saved = await submit(JSON.stringify(value));
    expect(saved.status).toBe(200);
    expect(saved.headers.get("cache-control")).toBe("private, no-store");
    const retry = await submit(JSON.stringify(value));
    expect((await retry.json()).kind).toBe("alreadySubmitted");
    expect(await transaction.homepageEvent.count({ where: { revisionId: input.revisionId } })).toBe(1);
    const expired = await request(auth, "sign-in/email", { email: credentials[0].email, password: credentials[0].password });
    await transaction.session.updateMany({ data: { expiresAt: new Date(0) } });
    const response = await handleHomepagePreview(auth, new Request(origin + "/preview", { headers: { cookie: cookie(expired) } }), () => readHomepagePreview(transaction, input.revisionId, input.version, siteId));
    expect(response.status).toBe(401);
  });
});

test("review, publish, restore and start-draft APIs enforce role boundaries, origins and private caching", async () => {
  await withAuth(async (auth, transaction) => {
    const { siteId, input } = await draftFixture(transaction);
    const editorRes = await request(auth, "sign-in/email", { email: credentials[0].email, password: credentials[0].password });
    const reviewerRes = await request(auth, "sign-in/email", { email: credentials[1].email, password: credentials[1].password });
    const editorCookie = cookie(editorRes);
    const reviewerCookie = cookie(reviewerRes);
    const editorUser = await transaction.user.findUniqueOrThrow({ where: { role: "EDITOR" } });
    const site = await transaction.site.findUniqueOrThrow({ where: { id: siteId }, select: { liveRevisionId: true } });

    await submitHomepageRevision(transaction, { revisionId: input.revisionId, version: input.version, confirmed: true }, { id: editorUser.id, name: editorUser.name }, siteId);

    const reviewStore = { decide: (body: unknown, actor: { id: string; name: string }) => reviewHomepageRevision(transaction, body, actor, siteId) };
    const publishStore = { publish: (body: unknown, actor: { id: string; name: string }) => publishHomepageRevision(transaction, body, actor, siteId) };
    const restoreStore = { restore: (body: unknown, actor: { id: string; name: string }) => restoreHomepageRevision(transaction, body, actor, siteId) };
    const startStore = { start: (body: unknown, actor: { id: string; name: string }) => startNewHomepageDraft(transaction, body, actor, siteId) };

    const reviewPayload = JSON.stringify({
      revisionId: input.revisionId, version: input.version, expectedLiveRevisionId: site.liveRevisionId, decision: "approve", confirmed: true,
    });
    const publishPayload = JSON.stringify({
      revisionId: input.revisionId, version: input.version, expectedLiveRevisionId: site.liveRevisionId, operationId: randomUUID(), confirmed: true,
    });
    const restorePayload = JSON.stringify({ sourceRevisionId: input.revisionId, confirmed: true });
    const startPayload = JSON.stringify({ confirmed: true, replacePending: true });

    expect((await handleHomepageReview(auth, new Request(origin + "/api/staff/homepage/review", {
      method: "POST", headers: { origin, "content-type": "application/json" }, body: reviewPayload,
    }), origin, reviewStore)).status).toBe(401);
    expect((await handleHomepagePublish(auth, new Request(origin + "/api/staff/homepage/publish", {
      method: "POST", headers: { origin, "content-type": "application/json" }, body: publishPayload,
    }), origin, publishStore)).status).toBe(401);
    expect((await handleHomepageRestore(auth, new Request(origin + "/api/staff/homepage/restore", {
      method: "POST", headers: { origin, "content-type": "application/json" }, body: restorePayload,
    }), origin, restoreStore)).status).toBe(401);

    expect((await handleHomepageReview(auth, new Request(origin + "/api/staff/homepage/review", {
      method: "POST", headers: { origin, cookie: editorCookie, "content-type": "application/json" }, body: reviewPayload,
    }), origin, reviewStore)).status).toBe(403);
    expect((await handleHomepagePublish(auth, new Request(origin + "/api/staff/homepage/publish", {
      method: "POST", headers: { origin, cookie: editorCookie, "content-type": "application/json" }, body: publishPayload,
    }), origin, publishStore)).status).toBe(403);

    expect((await handleHomepageRestore(auth, new Request(origin + "/api/staff/homepage/restore", {
      method: "POST", headers: { origin, cookie: reviewerCookie, "content-type": "application/json" }, body: restorePayload,
    }), origin, restoreStore)).status).toBe(403);
    expect((await handleStartDraft(auth, new Request(origin + "/api/staff/homepage/start-draft", {
      method: "POST", headers: { origin, cookie: reviewerCookie, "content-type": "application/json" }, body: startPayload,
    }), origin, startStore)).status).toBe(403);
    expect((await handleHomepageReview(auth, new Request(origin + "/api/staff/homepage/review", {
      method: "POST", headers: { origin: "https://untrusted.example", cookie: reviewerCookie, "content-type": "application/json" }, body: reviewPayload,
    }), origin, reviewStore)).status).toBe(403);

    const approved = await handleHomepageReview(auth, new Request(origin + "/api/staff/homepage/review", {
      method: "POST", headers: { origin, cookie: reviewerCookie, "content-type": "application/json" }, body: reviewPayload,
    }), origin, reviewStore);
    expect(approved.status).toBe(200);
    expect(approved.headers.get("cache-control")).toBe("private, no-store");

    expect((await handleHomepagePublish(auth, new Request(origin + "/api/staff/homepage/publish", {
      method: "POST", headers: { origin: "https://untrusted.example", cookie: reviewerCookie, "content-type": "application/json" }, body: publishPayload,
    }), origin, publishStore)).status).toBe(403);

    let revalidated = false;
    const published = await handleHomepagePublish(auth, new Request(origin + "/api/staff/homepage/publish", {
      method: "POST", headers: { origin, cookie: reviewerCookie, "content-type": "application/json" }, body: publishPayload,
    }), origin, publishStore, () => { revalidated = true; });
    expect(published.status).toBe(200);
    expect(revalidated).toBe(true);

    const restored = await handleHomepageRestore(auth, new Request(origin + "/api/staff/homepage/restore", {
      method: "POST", headers: { origin, cookie: editorCookie, "content-type": "application/json" }, body: restorePayload,
    }), origin, restoreStore);
    expect(restored.status).toBe(200);
    expect((await restored.json()).kind).toBe("restored");
  });
});
