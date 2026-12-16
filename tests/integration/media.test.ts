import "dotenv/config";
import { randomUUID } from "node:crypto";
import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import sharp from "sharp";
import { afterAll, afterEach, beforeAll, beforeEach, expect, test } from "vitest";
import { PHOTO_MAX_BYTES } from "../../src/features/media/photo";
import { createDatabaseClient } from "../../src/server/database/client";
import { getTestDatabaseUrl } from "../../src/server/database/environment";
import { readHeadlineDraft, saveHeadlineDraft } from "../../src/server/homepage/draft";
import { restoreHomepageRevision } from "../../src/server/homepage/history";
import { publishHomepageRevision } from "../../src/server/homepage/publish";
import { reviewHomepageRevision } from "../../src/server/homepage/review";
import { seedHomepage } from "../../src/server/homepage/seed";
import { submitHomepageRevision } from "../../src/server/homepage/submit";
import {
  cleanupUnreferencedMedia,
  processAndStorePhoto,
  readPublicLiveMedia,
  readStaffMedia,
  uploadHomepagePhoto,
} from "../../src/server/media/storage";

const database = createDatabaseClient(getTestDatabaseUrl(process.env));
let siteId: string;
let storageDir: string;
let editorActor: { id: string; name: string };
let reviewerActor: { id: string; name: string };
const createdUserIds: string[] = [];

beforeAll(async () => {
  let editor = await database.user.findUnique({ where: { role: "EDITOR" } });
  if (!editor) {
    editor = await database.user.create({
      data: { id: randomUUID(), role: "EDITOR", name: "Media Editor", email: randomUUID() + "@mindspire.example" },
    });
    createdUserIds.push(editor.id);
  }
  let reviewer = await database.user.findUnique({ where: { role: "REVIEWER" } });
  if (!reviewer) {
    reviewer = await database.user.create({
      data: { id: randomUUID(), role: "REVIEWER", name: "Media Reviewer", email: randomUUID() + "@mindspire.example" },
    });
    createdUserIds.push(reviewer.id);
  }
  editorActor = { id: editor.id, name: editor.name };
  reviewerActor = { id: reviewer.id, name: reviewer.name };
});

beforeEach(async () => {
  siteId = "media-test-" + randomUUID();
  storageDir = await mkdtemp(path.join(os.tmpdir(), "mindspire-media-"));
  await seedHomepage(database, siteId);
});

afterEach(async () => {
  await database.$transaction([
    database.site.updateMany({ where: { id: siteId }, data: { liveRevisionId: null } }),
    database.site.deleteMany({ where: { id: siteId } }),
  ]);
  await rm(storageDir, { recursive: true, force: true });
});

afterAll(async () => {
  for (const id of createdUserIds) await database.user.deleteMany({ where: { id } });
  await database.$disconnect();
});

async function sampleImage(format: "jpeg" | "png" | "webp", width = 320, height = 180) {
  const pipeline = sharp({
    create: { width, height, channels: 3, background: { r: 120, g: 120, b: 120 } },
  });
  if (format === "jpeg") return pipeline.jpeg().toBuffer();
  if (format === "png") return pipeline.png().toBuffer();
  return pipeline.webp().toBuffer();
}

test("Sharp rejects oversized bytes, oversized pixels, mislabeled bytes and corrupt files while re-encoding valid images and stripping metadata", async () => {
  const validJpeg = await sharp({
    create: { width: 300, height: 200, channels: 3, background: { r: 90, g: 90, b: 90 } },
  })
    .withExif({ IFD0: { ImageDescription: "Secret EXIF tag" } })
    .jpeg()
    .toBuffer();

  const stored = await processAndStorePhoto(validJpeg, { storageDir, claimedMimeType: "image/jpeg" });
  expect(stored.valid).toBe(true);
  if (!stored.valid) throw new Error("Expected valid stored photo.");
  expect(stored.photo.mimeType).toBe("image/webp");
  expect(stored.photo.storageKey).toMatch(/^[a-f0-9-]{36}\.webp$/i);

  const reencodedBytes = await readFile(path.join(storageDir, stored.photo.storageKey));
  const reencodedMeta = await sharp(reencodedBytes).metadata();
  expect(reencodedMeta.format).toBe("webp");
  expect(reencodedMeta.exif).toBeUndefined();

  // Oversized byte payload (> 5 MB) rejected before decoding.
  const tooLargeBytes = Buffer.alloc(PHOTO_MAX_BYTES + 1, 0xff);
  expect(await processAndStorePhoto(tooLargeBytes, { storageDir, claimedMimeType: "image/jpeg" }))
    .toMatchObject({ valid: false, status: 413 });

  // Oversized dimensions (> 16 MP) rejected cleanly.
  const tooManyPixels = await sharp({
    create: { width: 4001, height: 4001, channels: 3, background: { r: 10, g: 10, b: 10 } },
  }).png({ compressionLevel: 9 }).toBuffer();
  expect(tooManyPixels.byteLength).toBeLessThan(PHOTO_MAX_BYTES);
  expect(await processAndStorePhoto(tooManyPixels, { storageDir, claimedMimeType: "image/png" }))
    .toMatchObject({ valid: false, status: 400 });

  // Mislabeled SVG / text bytes pretending to be JPEG rejected.
  const fakeJpeg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');
  expect(await processAndStorePhoto(fakeJpeg, { storageDir, claimedMimeType: "image/jpeg" }))
    .toMatchObject({ valid: false, status: 400 });

  // Corrupt random bytes rejected.
  const corrupt = Buffer.from("not-an-image-at-all");
  expect(await processAndStorePhoto(corrupt, { storageDir, claimedMimeType: "image/png" }))
    .toMatchObject({ valid: false, status: 400 });
});

test("photos stay private until published, remain available in authorized history, restore with older revisions, and unreferenced files clean up safely", async () => {
  const pngA = await sampleImage("png");
  const webpB = await sampleImage("webp");
  const abandonedPng = await sampleImage("png", 100, 100);

  const uploadA = await uploadHomepagePhoto(database, pngA, editorActor, { storageDir, claimedMimeType: "image/png", siteId });
  const uploadB = await uploadHomepagePhoto(database, webpB, editorActor, { storageDir, claimedMimeType: "image/webp", siteId });
  const uploadAbandoned = await uploadHomepagePhoto(database, abandonedPng, editorActor, { storageDir, claimedMimeType: "image/png", siteId });
  if (uploadA.kind !== "uploaded" || uploadB.kind !== "uploaded" || uploadAbandoned.kind !== "uploaded") {
    throw new Error("Expected uploads to succeed.");
  }

  // Before publishing, photo A is private: staff can read it, public route denies it (null -> 404).
  expect(await readStaffMedia(database, uploadA.asset.id, { storageDir, siteId })).not.toBeNull();
  expect(await readPublicLiveMedia(database, uploadA.asset.id, { storageDir, siteId })).toBeNull();

  // Attach distinct Welcome photo (A) and Campus life photo (B) to the same draft.
  const draft1 = (await readHeadlineDraft(database, siteId))!;
  const saved1 = await database.$transaction(tx => saveHeadlineDraft(tx, {
    revisionId: draft1.id,
    version: draft1.version,
    headline: "Release with two distinct photos",
    content: {
      ...draft1.content,
      headline: "Release with two distinct photos",
      welcomePhotoAlt: "Welcome courtyard photo A",
      campusPhotoAlt: "Campus seminar photo B",
    },
    welcomePhotoAssetId: uploadA.asset.id,
    photoAssetId: uploadB.asset.id,
  }, siteId));
  expect(saved1.kind).toBe("saved");
  if (saved1.kind !== "saved") throw new Error("Expected saved1.");
  expect(saved1.draft.welcomePhotoAssetId).toBe(uploadA.asset.id);
  expect(saved1.draft.photoAssetId).toBe(uploadB.asset.id);

  const initialLiveId = (await database.site.findUniqueOrThrow({ where: { id: siteId } })).liveRevisionId;
  await database.$transaction(tx => submitHomepageRevision(tx, { revisionId: saved1.draft.id, version: saved1.draft.version, confirmed: true }, editorActor, siteId));
  await database.$transaction(tx => reviewHomepageRevision(tx, {
    revisionId: saved1.draft.id, version: saved1.draft.version, expectedLiveRevisionId: initialLiveId, decision: "approve", confirmed: true,
  }, reviewerActor, siteId));

  // Approved but unreleased photos MUST still be denied publicly.
  expect(await readPublicLiveMedia(database, uploadA.asset.id, { storageDir, siteId })).toBeNull();
  expect(await readPublicLiveMedia(database, uploadB.asset.id, { storageDir, siteId })).toBeNull();

  // Publish revision -> BOTH welcome photo A and campus life photo B are now public!
  await database.$transaction(tx => publishHomepageRevision(tx, {
    revisionId: saved1.draft.id, version: saved1.draft.version, expectedLiveRevisionId: initialLiveId, operationId: randomUUID(), confirmed: true,
  }, reviewerActor, siteId));
  expect(await readPublicLiveMedia(database, uploadA.asset.id, { storageDir, siteId })).not.toBeNull();
  expect(await readPublicLiveMedia(database, uploadB.asset.id, { storageDir, siteId })).not.toBeNull();

  // Replace only the Welcome photo (clear to placeholder) while keeping Campus life photo B -> A becomes 404 publicly, B stays 200 publicly!
  const restoredForB = await database.$transaction(tx => restoreHomepageRevision(tx, { sourceRevisionId: saved1.draft.id, confirmed: true }, editorActor, siteId));
  if (restoredForB.kind !== "restored") throw new Error("Expected new draft.");
  expect(restoredForB.draft.welcomePhotoAssetId).toBe(uploadA.asset.id);
  expect(restoredForB.draft.photoAssetId).toBe(uploadB.asset.id);

  const saved2 = await database.$transaction(tx => saveHeadlineDraft(tx, {
    revisionId: restoredForB.draft.id,
    version: restoredForB.draft.version,
    headline: "Release with campus photo B only",
    content: { ...restoredForB.draft.content, headline: "Release with campus photo B only" },
    welcomePhotoAssetId: null,
  }, siteId));
  if (saved2.kind !== "saved") throw new Error("Expected saved2.");
  await database.$transaction(tx => submitHomepageRevision(tx, { revisionId: saved2.draft.id, version: saved2.draft.version, confirmed: true }, editorActor, siteId));
  await database.$transaction(tx => reviewHomepageRevision(tx, {
    revisionId: saved2.draft.id, version: saved2.draft.version, expectedLiveRevisionId: saved1.draft.id, decision: "approve", confirmed: true,
  }, reviewerActor, siteId));
  await database.$transaction(tx => publishHomepageRevision(tx, {
    revisionId: saved2.draft.id, version: saved2.draft.version, expectedLiveRevisionId: saved1.draft.id, operationId: randomUUID(), confirmed: true,
  }, reviewerActor, siteId));

  expect(await readPublicLiveMedia(database, uploadB.asset.id, { storageDir, siteId })).not.toBeNull();
  expect(await readPublicLiveMedia(database, uploadA.asset.id, { storageDir, siteId })).toBeNull();
  expect(await readStaffMedia(database, uploadA.asset.id, { storageDir, siteId })).not.toBeNull();

  // Cleanup deletes ONLY the unreferenced abandoned upload, preserving both historical Welcome photo A and live Campus photo B.
  const removed = await cleanupUnreferencedMedia(database, { storageDir, siteId });
  expect(removed).toBe(1);
  expect(await readdir(storageDir)).toHaveLength(2);
  expect(await readStaffMedia(database, uploadAbandoned.asset.id, { storageDir, siteId })).toBeNull();
  expect(await readStaffMedia(database, uploadA.asset.id, { storageDir, siteId })).not.toBeNull();

  // Restoring the older revision restores BOTH its Welcome photo A and Campus photo B!
  const restoredA = await database.$transaction(tx => restoreHomepageRevision(tx, { sourceRevisionId: saved1.draft.id, confirmed: true }, editorActor, siteId));
  expect(restoredA.kind).toBe("restored");
  if (restoredA.kind === "restored") {
    expect(restoredA.draft.welcomePhotoAssetId).toBe(uploadA.asset.id);
    expect(restoredA.draft.photoAssetId).toBe(uploadB.asset.id);
  }
});
