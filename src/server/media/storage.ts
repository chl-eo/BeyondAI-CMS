import { randomUUID } from "node:crypto";
import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp, { type Metadata, type OutputInfo } from "sharp";
import type { Prisma, PrismaClient } from "../../generated/prisma/client";
import {
  isAllowedPhotoMimeType,
  isAllowedSharpFormat,
  PHOTO_MAX_PIXELS,
  validatePhotoByteSize,
  validatePhotoDimensions,
} from "../../features/media/photo";
import { extractAnnouncementMediaIds } from "../../features/announcements/rich-text";
import { isRevisionId } from "../../features/homepage/revision";

const STORAGE_KEY_PATTERN = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}\.webp$/i;
const MAX_CONCURRENT_JOBS = 2;
let activeJobs = 0;
const waiters: (() => void)[] = [];

async function withProcessingSlot<T>(task: () => Promise<T>): Promise<T> {
  if (activeJobs >= MAX_CONCURRENT_JOBS) {
    await new Promise<void>(resolve => { waiters.push(resolve); });
  }
  activeJobs += 1;
  try {
    return await task();
  } finally {
    activeJobs -= 1;
    waiters.shift()?.();
  }
}

export function resolveMediaStorageDir(env: NodeJS.ProcessEnv = process.env) {
  const configured = env.MINDSPIRE_STORAGE_DIR?.trim();
  return configured ? path.resolve(configured) : path.resolve(process.cwd(), "storage", "media");
}

export function isValidStorageKey(key: string) {
  return STORAGE_KEY_PATTERN.test(key);
}

export type StoredPhotoMeta = {
  storageKey: string;
  mimeType: "image/webp";
  byteSize: number;
  width: number;
  height: number;
};

export type ProcessPhotoResult =
  | { valid: true; photo: StoredPhotoMeta }
  | { valid: false; message: string; status: 400 | 413 };

export async function processAndStorePhoto(
  buffer: Buffer,
  options: { storageDir?: string; claimedMimeType?: string } = {},
): Promise<ProcessPhotoResult> {
  const sizeCheck = validatePhotoByteSize(buffer.byteLength);
  if (!sizeCheck.valid) {
    return { valid: false, message: sizeCheck.message, status: buffer.byteLength > 0 ? 413 : 400 };
  }
  if (options.claimedMimeType && !isAllowedPhotoMimeType(options.claimedMimeType)) {
    return { valid: false, message: "Select a JPEG, PNG or WebP photo.", status: 400 };
  }

  return withProcessingSlot(async () => {
    let metadata: Metadata;
    try {
      metadata = await sharp(buffer, { limitInputPixels: PHOTO_MAX_PIXELS, failOn: "error" }).metadata();
    } catch {
      return { valid: false, message: "The selected file is not a valid JPEG, PNG or WebP image within 16 megapixels.", status: 400 };
    }

    if (!isAllowedSharpFormat(metadata.format)) {
      return { valid: false, message: "Select a genuine JPEG, PNG or WebP photo.", status: 400 };
    }
    const dimCheck = validatePhotoDimensions(metadata.width, metadata.height);
    if (!dimCheck.valid) {
      return { valid: false, message: dimCheck.message, status: 400 };
    }

    let output: { data: Buffer; info: OutputInfo };
    try {
      // Sharp strips EXIF/IPTC/XMP metadata by default when withMetadata() is omitted.
      output = await sharp(buffer, { limitInputPixels: PHOTO_MAX_PIXELS, failOn: "error" })
        .rotate()
        .resize({ width: 1600, height: 1200, fit: "inside", withoutEnlargement: true })
        .webp({ quality: 84 })
        .toBuffer({ resolveWithObject: true });
    } catch {
      return { valid: false, message: "The selected image could not be processed.", status: 400 };
    }

    const storageDir = options.storageDir ?? resolveMediaStorageDir();
    await mkdir(storageDir, { recursive: true });
    const storageKey = `${randomUUID()}.webp`;
    const filePath = path.join(storageDir, storageKey);
    await writeFile(filePath, output.data, { flag: "wx" });

    return {
      valid: true,
      photo: {
        storageKey,
        mimeType: "image/webp",
        byteSize: output.info.size,
        width: output.info.width,
        height: output.info.height,
      },
    };
  });
}

export async function readStoredMediaFile(storageKey: string, storageDir = resolveMediaStorageDir()): Promise<Buffer | null> {
  if (!isValidStorageKey(storageKey)) return null;
  const resolved = path.resolve(storageDir, storageKey);
  if (path.dirname(resolved) !== path.resolve(storageDir)) return null;
  try {
    return await readFile(resolved);
  } catch {
    return null;
  }
}

export async function deleteStoredMediaFile(storageKey: string, storageDir = resolveMediaStorageDir()): Promise<void> {
  if (!isValidStorageKey(storageKey)) return;
  const resolved = path.resolve(storageDir, storageKey);
  if (path.dirname(resolved) !== path.resolve(storageDir)) return;
  try {
    await unlink(resolved);
  } catch {
    // Ignore missing files during cleanup.
  }
}

export type UploadedMediaAsset = {
  id: string;
  mimeType: string;
  byteSize: number;
  width: number;
  height: number;
};

export type PhotoUploadResult =
  | { kind: "uploaded"; asset: UploadedMediaAsset }
  | { kind: "invalid"; message: string; status: 400 | 413 };

export async function uploadHomepagePhoto(
  database: Pick<PrismaClient, "mediaAsset">,
  buffer: Buffer,
  actor: { id: string },
  options: { storageDir?: string; claimedMimeType?: string; siteId?: string } = {},
): Promise<PhotoUploadResult> {
  const storageDir = options.storageDir ?? resolveMediaStorageDir();
  const siteId = options.siteId ?? "main";
  // File decoding and re-encoding stay outside database transactions.
  const processed = await processAndStorePhoto(buffer, { storageDir, claimedMimeType: options.claimedMimeType });
  if (!processed.valid) {
    return { kind: "invalid", message: processed.message, status: processed.status };
  }
  try {
    const asset = await database.mediaAsset.create({
      data: {
        siteId,
        storageKey: processed.photo.storageKey,
        mimeType: processed.photo.mimeType,
        byteSize: processed.photo.byteSize,
        width: processed.photo.width,
        height: processed.photo.height,
        createdById: actor.id,
      },
      select: { id: true, mimeType: true, byteSize: true, width: true, height: true },
    });
    return { kind: "uploaded", asset };
  } catch (error) {
    await deleteStoredMediaFile(processed.photo.storageKey, storageDir);
    throw error;
  }
}

export async function readPublicLiveMedia(
  database: Pick<Prisma.TransactionClient, "site"> & {
    announcement?: Pick<Prisma.TransactionClient["announcement"], "findMany">;
    mediaAsset?: Pick<Prisma.TransactionClient["mediaAsset"], "findFirst">;
  },
  assetId: unknown,
  options: { storageDir?: string; siteId?: string } = {},
) {
  if (!isRevisionId(assetId)) return null;
  const siteId = options.siteId ?? "main";
  const site = await database.site.findUnique({
    where: { id: siteId },
    select: {
      liveRevision: {
        select: {
          status: true,
          welcomePhotoAsset: { select: { id: true, storageKey: true, mimeType: true } },
          photoAsset: { select: { id: true, storageKey: true, mimeType: true } },
        },
      },
    },
  });
  const live = site?.liveRevision;
  let matched: { id: string; storageKey: string; mimeType: string } | null = null;
  if (live && live.status === "PUBLISHED") {
    matched = live.photoAsset?.id === assetId
      ? live.photoAsset
      : live.welcomePhotoAsset?.id === assetId
        ? live.welcomePhotoAsset
        : null;
  }

  if (!matched && database.announcement && database.mediaAsset) {
    const liveNotices = await database.announcement.findMany({
      where: {
        siteId,
        withdrawnAt: null,
        publishedAt: { not: null },
        liveRevision: { status: "PUBLISHED", fullContent: { contains: assetId, mode: "insensitive" } },
      },
      select: { liveRevision: { select: { fullContent: true } } },
    });
    const referencedInLiveNotice = liveNotices.some(notice =>
      extractAnnouncementMediaIds(notice.liveRevision?.fullContent ?? "").includes(assetId.toLowerCase()),
    );
    if (referencedInLiveNotice) {
      matched = await database.mediaAsset.findFirst({
        where: { id: assetId, siteId },
        select: { id: true, storageKey: true, mimeType: true },
      });
    }
  }

  if (!matched) return null;
  const bytes = await readStoredMediaFile(matched.storageKey, options.storageDir ?? resolveMediaStorageDir());
  if (!bytes) return null;
  return { bytes, mimeType: matched.mimeType };
}

export async function readStaffMedia(
  database: Pick<Prisma.TransactionClient, "mediaAsset">,
  assetId: unknown,
  options: { storageDir?: string; siteId?: string } = {},
) {
  if (!isRevisionId(assetId)) return null;
  const asset = await database.mediaAsset.findFirst({
    where: { id: assetId, siteId: options.siteId ?? "main" },
    select: { storageKey: true, mimeType: true },
  });
  if (!asset) return null;
  const bytes = await readStoredMediaFile(asset.storageKey, options.storageDir ?? resolveMediaStorageDir());
  if (!bytes) return null;
  return { bytes, mimeType: asset.mimeType };
}

export async function cleanupUnreferencedMedia(
  database: Pick<PrismaClient, "mediaAsset"> & {
    announcementRevision?: Pick<PrismaClient["announcementRevision"], "findMany">;
  },
  options: { storageDir?: string; siteId?: string; excludeAssetIds?: string[] } = {},
) {
  const storageDir = options.storageDir ?? resolveMediaStorageDir();
  const siteId = options.siteId ?? "main";
  const excluded = new Set(options.excludeAssetIds ?? []);
  if (database.announcementRevision) {
    const noticeRevisions = await database.announcementRevision.findMany({
      where: { announcement: { siteId }, fullContent: { not: "" } },
      select: { fullContent: true },
    });
    for (const rev of noticeRevisions) {
      for (const id of extractAnnouncementMediaIds(rev.fullContent)) {
        excluded.add(id);
      }
    }
  }
  const excludeList = Array.from(excluded);
  const unused = await database.mediaAsset.findMany({
    where: {
      siteId,
      homepageRevisions: { none: {} },
      welcomeHomepageRevisions: { none: {} },
      ...(excludeList.length ? { id: { notIn: excludeList } } : {}),
    },
    select: { id: true, storageKey: true },
  });
  let removed = 0;
  for (const asset of unused) {
    const deleted = await database.mediaAsset.deleteMany({
      where: { id: asset.id, homepageRevisions: { none: {} }, welcomeHomepageRevisions: { none: {} } },
    });
    if (deleted.count === 1) {
      await deleteStoredMediaFile(asset.storageKey, storageDir);
      removed += 1;
    }
  }
  return removed;
}
