ALTER TABLE "HomepageRevision"
    ADD COLUMN "version" INTEGER NOT NULL DEFAULT 1,
    ADD COLUMN "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

UPDATE "HomepageRevision" SET "updatedAt" = "createdAt";

ALTER TABLE "HomepageRevision" ADD CONSTRAINT "HomepageRevision_version_positive"
    CHECK ("version" > 0);
