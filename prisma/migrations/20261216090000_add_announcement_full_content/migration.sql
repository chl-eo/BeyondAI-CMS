ALTER TABLE "AnnouncementRevision" ADD COLUMN "fullContent" TEXT NOT NULL DEFAULT '';

CREATE OR REPLACE FUNCTION "protect_announcement_snapshot"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF OLD."status"::text <> 'DRAFT' AND (
        NEW."id" IS DISTINCT FROM OLD."id" OR
        NEW."announcementId" IS DISTINCT FROM OLD."announcementId" OR
        NEW."number" IS DISTINCT FROM OLD."number" OR
        NEW."title" IS DISTINCT FROM OLD."title" OR
        NEW."summary" IS DISTINCT FROM OLD."summary" OR
        NEW."fullContent" IS DISTINCT FROM OLD."fullContent" OR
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
