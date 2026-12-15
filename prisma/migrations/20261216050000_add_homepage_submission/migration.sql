ALTER TYPE "HomepageRevisionStatus" ADD VALUE 'IN_REVIEW';
CREATE TYPE "HomepageEventKind" AS ENUM ('SUBMITTED');

CREATE TABLE "HomepageEvent" (
    "id" TEXT NOT NULL,
    "revisionId" TEXT NOT NULL,
    "revisionVersion" INTEGER NOT NULL,
    "kind" "HomepageEventKind" NOT NULL,
    "actorId" TEXT,
    "actorName" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "HomepageEvent_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "HomepageEvent_version_positive" CHECK ("revisionVersion" > 0)
);

CREATE UNIQUE INDEX "HomepageEvent_revisionId_kind_key" ON "HomepageEvent"("revisionId", "kind");
CREATE INDEX "HomepageEvent_actorId_idx" ON "HomepageEvent"("actorId");
ALTER TABLE "HomepageEvent" ADD CONSTRAINT "HomepageEvent_revisionId_fkey"
    FOREIGN KEY ("revisionId") REFERENCES "HomepageRevision"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "HomepageEvent" ADD CONSTRAINT "HomepageEvent_actorId_fkey"
    FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE FUNCTION "protect_homepage_snapshot"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF OLD."status"::text <> 'DRAFT' AND (
        NEW."id" IS DISTINCT FROM OLD."id" OR
        NEW."siteId" IS DISTINCT FROM OLD."siteId" OR
        NEW."number" IS DISTINCT FROM OLD."number" OR
        NEW."headline" IS DISTINCT FROM OLD."headline" OR
        NEW."version" IS DISTINCT FROM OLD."version" OR
        NEW."createdAt" IS DISTINCT FROM OLD."createdAt" OR
        NEW."status"::text = 'DRAFT'
    ) THEN
        RAISE EXCEPTION 'A frozen homepage revision cannot be edited or reopened as a draft.';
    END IF;
    RETURN NEW;
END;
$$;

CREATE TRIGGER "HomepageRevision_protect_snapshot"
    BEFORE UPDATE ON "HomepageRevision"
    FOR EACH ROW EXECUTE FUNCTION "protect_homepage_snapshot"();
