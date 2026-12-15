ALTER TYPE "HomepageRevisionStatus" ADD VALUE 'CHANGES_REQUESTED';
ALTER TYPE "HomepageRevisionStatus" ADD VALUE 'APPROVED';
ALTER TYPE "HomepageRevisionStatus" ADD VALUE 'REPLACED';

ALTER TYPE "HomepageEventKind" ADD VALUE 'CHANGES_REQUESTED';
ALTER TYPE "HomepageEventKind" ADD VALUE 'APPROVED';
ALTER TYPE "HomepageEventKind" ADD VALUE 'PUBLISHED';
ALTER TYPE "HomepageEventKind" ADD VALUE 'RESTORED';
ALTER TYPE "HomepageEventKind" ADD VALUE 'REPLACED';

ALTER TABLE "HomepageRevision"
    ADD COLUMN "content" JSONB,
    ADD COLUMN "baseRevisionId" TEXT,
    ADD COLUMN "restoredFromRevisionId" TEXT;

CREATE INDEX "HomepageRevision_baseRevisionId_idx" ON "HomepageRevision"("baseRevisionId");
CREATE INDEX "HomepageRevision_restoredFromRevisionId_idx" ON "HomepageRevision"("restoredFromRevisionId");

ALTER TABLE "HomepageRevision" ADD CONSTRAINT "HomepageRevision_baseRevisionId_fkey"
    FOREIGN KEY ("baseRevisionId") REFERENCES "HomepageRevision"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "HomepageRevision" ADD CONSTRAINT "HomepageRevision_restoredFromRevisionId_fkey"
    FOREIGN KEY ("restoredFromRevisionId") REFERENCES "HomepageRevision"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "HomepageEvent"
    ADD COLUMN "note" TEXT,
    ADD COLUMN "operationId" TEXT;

CREATE UNIQUE INDEX "HomepageEvent_operationId_key" ON "HomepageEvent"("operationId");

CREATE OR REPLACE FUNCTION "protect_homepage_snapshot"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF OLD."status"::text <> 'DRAFT' AND (
        NEW."id" IS DISTINCT FROM OLD."id" OR
        NEW."siteId" IS DISTINCT FROM OLD."siteId" OR
        NEW."number" IS DISTINCT FROM OLD."number" OR
        NEW."headline" IS DISTINCT FROM OLD."headline" OR
        NEW."content" IS DISTINCT FROM OLD."content" OR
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
