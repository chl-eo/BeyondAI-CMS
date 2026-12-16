CREATE TABLE "MediaAsset" (
    "id" TEXT NOT NULL,
    "siteId" TEXT NOT NULL,
    "storageKey" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "byteSize" INTEGER NOT NULL,
    "width" INTEGER NOT NULL,
    "height" INTEGER NOT NULL,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "MediaAsset_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "MediaAsset_byteSize_positive" CHECK ("byteSize" > 0),
    CONSTRAINT "MediaAsset_dimensions_positive" CHECK ("width" > 0 AND "height" > 0)
);

CREATE UNIQUE INDEX "MediaAsset_storageKey_key" ON "MediaAsset"("storageKey");
CREATE INDEX "MediaAsset_siteId_idx" ON "MediaAsset"("siteId");
CREATE INDEX "MediaAsset_createdById_idx" ON "MediaAsset"("createdById");

ALTER TABLE "MediaAsset" ADD CONSTRAINT "MediaAsset_siteId_fkey"
    FOREIGN KEY ("siteId") REFERENCES "Site"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "MediaAsset" ADD CONSTRAINT "MediaAsset_createdById_fkey"
    FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "HomepageRevision" ADD COLUMN "photoAssetId" TEXT;
CREATE INDEX "HomepageRevision_photoAssetId_idx" ON "HomepageRevision"("photoAssetId");
ALTER TABLE "HomepageRevision" ADD CONSTRAINT "HomepageRevision_photoAssetId_fkey"
    FOREIGN KEY ("photoAssetId") REFERENCES "MediaAsset"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE OR REPLACE FUNCTION "protect_homepage_snapshot"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF OLD."status"::text <> 'DRAFT' AND (
        NEW."id" IS DISTINCT FROM OLD."id" OR
        NEW."siteId" IS DISTINCT FROM OLD."siteId" OR
        NEW."number" IS DISTINCT FROM OLD."number" OR
        NEW."headline" IS DISTINCT FROM OLD."headline" OR
        NEW."content" IS DISTINCT FROM OLD."content" OR
        NEW."photoAssetId" IS DISTINCT FROM OLD."photoAssetId" OR
        NEW."version" IS DISTINCT FROM OLD."version" OR
        NEW."baseRevisionId" IS DISTINCT FROM OLD."baseRevisionId" OR
        NEW."restoredFromRevisionId" IS DISTINCT FROM OLD."restoredFromRevisionId" OR
        NEW."createdAt" IS DISTINCT FROM OLD."createdAt" OR
        NEW."status"::text = 'DRAFT'
    ) THEN
        RAISE EXCEPTION 'A frozen homepage revision cannot be edited or reopened as a draft.';
    END IF;
    RETURN NEW;
END;
$$;

CREATE TYPE "AnnouncementRevisionStatus" AS ENUM (
    'DRAFT', 'IN_REVIEW', 'CHANGES_REQUESTED', 'APPROVED', 'PUBLISHED', 'REPLACED', 'WITHDRAWN'
);

CREATE TYPE "AnnouncementEventKind" AS ENUM (
    'SUBMITTED', 'CHANGES_REQUESTED', 'APPROVED', 'PUBLISHED', 'REPLACED', 'WITHDRAWN'
);

CREATE TABLE "Announcement" (
    "id" TEXT NOT NULL,
    "siteId" TEXT NOT NULL,
    "liveRevisionId" TEXT,
    "publishedAt" TIMESTAMP(3),
    "withdrawnAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Announcement_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "AnnouncementRevision" (
    "id" TEXT NOT NULL,
    "announcementId" TEXT NOT NULL,
    "number" INTEGER NOT NULL,
    "status" "AnnouncementRevisionStatus" NOT NULL DEFAULT 'DRAFT',
    "title" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "baseRevisionId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AnnouncementRevision_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "AnnouncementRevision_version_positive" CHECK ("version" > 0)
);

CREATE TABLE "AnnouncementEvent" (
    "id" TEXT NOT NULL,
    "revisionId" TEXT NOT NULL,
    "revisionVersion" INTEGER NOT NULL,
    "kind" "AnnouncementEventKind" NOT NULL,
    "actorId" TEXT,
    "actorName" TEXT NOT NULL,
    "note" TEXT,
    "operationId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AnnouncementEvent_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "AnnouncementEvent_version_positive" CHECK ("revisionVersion" > 0)
);

CREATE UNIQUE INDEX "Announcement_id_liveRevisionId_key" ON "Announcement"("id", "liveRevisionId");
CREATE INDEX "Announcement_siteId_publishedAt_idx" ON "Announcement"("siteId", "publishedAt");
CREATE UNIQUE INDEX "AnnouncementRevision_announcementId_id_key" ON "AnnouncementRevision"("announcementId", "id");
CREATE UNIQUE INDEX "AnnouncementRevision_announcementId_number_key" ON "AnnouncementRevision"("announcementId", "number");
CREATE INDEX "AnnouncementRevision_baseRevisionId_idx" ON "AnnouncementRevision"("baseRevisionId");
CREATE UNIQUE INDEX "AnnouncementEvent_operationId_key" ON "AnnouncementEvent"("operationId");
CREATE UNIQUE INDEX "AnnouncementEvent_revisionId_kind_key" ON "AnnouncementEvent"("revisionId", "kind");
CREATE INDEX "AnnouncementEvent_actorId_idx" ON "AnnouncementEvent"("actorId");

ALTER TABLE "Announcement" ADD CONSTRAINT "Announcement_siteId_fkey"
    FOREIGN KEY ("siteId") REFERENCES "Site"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "AnnouncementRevision" ADD CONSTRAINT "AnnouncementRevision_announcementId_fkey"
    FOREIGN KEY ("announcementId") REFERENCES "Announcement"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "AnnouncementRevision" ADD CONSTRAINT "AnnouncementRevision_baseRevisionId_fkey"
    FOREIGN KEY ("baseRevisionId") REFERENCES "AnnouncementRevision"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Announcement" ADD CONSTRAINT "Announcement_id_liveRevisionId_fkey"
    FOREIGN KEY ("id", "liveRevisionId") REFERENCES "AnnouncementRevision"("announcementId", "id") ON DELETE NO ACTION ON UPDATE NO ACTION;
ALTER TABLE "AnnouncementEvent" ADD CONSTRAINT "AnnouncementEvent_revisionId_fkey"
    FOREIGN KEY ("revisionId") REFERENCES "AnnouncementRevision"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "AnnouncementEvent" ADD CONSTRAINT "AnnouncementEvent_actorId_fkey"
    FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE FUNCTION "protect_announcement_snapshot"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF OLD."status"::text <> 'DRAFT' AND (
        NEW."id" IS DISTINCT FROM OLD."id" OR
        NEW."announcementId" IS DISTINCT FROM OLD."announcementId" OR
        NEW."number" IS DISTINCT FROM OLD."number" OR
        NEW."title" IS DISTINCT FROM OLD."title" OR
        NEW."summary" IS DISTINCT FROM OLD."summary" OR
        NEW."version" IS DISTINCT FROM OLD."version" OR
        NEW."baseRevisionId" IS DISTINCT FROM OLD."baseRevisionId" OR
        NEW."createdAt" IS DISTINCT FROM OLD."createdAt" OR
        NEW."status"::text = 'DRAFT'
    ) THEN
        RAISE EXCEPTION 'A frozen announcement revision cannot be edited or reopened as a draft.';
    END IF;
    RETURN NEW;
END;
$$;

CREATE TRIGGER "AnnouncementRevision_protect_snapshot"
    BEFORE UPDATE ON "AnnouncementRevision"
    FOR EACH ROW EXECUTE FUNCTION "protect_announcement_snapshot"();

CREATE TABLE "Inquiry" (
    "id" TEXT NOT NULL,
    "siteId" TEXT NOT NULL,
    "topic" TEXT NOT NULL,
    "replyEmail" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "handled" BOOLEAN NOT NULL DEFAULT false,
    "dedupKey" TEXT NOT NULL,
    "submissionId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Inquiry_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "Inquiry_submissionId_key" ON "Inquiry"("submissionId");
CREATE INDEX "Inquiry_siteId_createdAt_idx" ON "Inquiry"("siteId", "createdAt");
CREATE INDEX "Inquiry_siteId_dedupKey_createdAt_idx" ON "Inquiry"("siteId", "dedupKey", "createdAt");

ALTER TABLE "Inquiry" ADD CONSTRAINT "Inquiry_siteId_fkey"
    FOREIGN KEY ("siteId") REFERENCES "Site"("id") ON DELETE CASCADE ON UPDATE CASCADE;
