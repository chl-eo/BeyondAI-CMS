ALTER TABLE "HomepageRevision" ADD COLUMN "welcomePhotoAssetId" TEXT;
CREATE INDEX "HomepageRevision_welcomePhotoAssetId_idx" ON "HomepageRevision"("welcomePhotoAssetId");
ALTER TABLE "HomepageRevision" ADD CONSTRAINT "HomepageRevision_welcomePhotoAssetId_fkey"
    FOREIGN KEY ("welcomePhotoAssetId") REFERENCES "MediaAsset"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TYPE "AnnouncementEventKind" ADD VALUE 'CREATED';

CREATE OR REPLACE FUNCTION "protect_homepage_snapshot"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF OLD."status"::text <> 'DRAFT' AND (
        NEW."id" IS DISTINCT FROM OLD."id" OR
        NEW."siteId" IS DISTINCT FROM OLD."siteId" OR
        NEW."number" IS DISTINCT FROM OLD."number" OR
        NEW."headline" IS DISTINCT FROM OLD."headline" OR
        NEW."content" IS DISTINCT FROM OLD."content" OR
        NEW."welcomePhotoAssetId" IS DISTINCT FROM OLD."welcomePhotoAssetId" OR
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
