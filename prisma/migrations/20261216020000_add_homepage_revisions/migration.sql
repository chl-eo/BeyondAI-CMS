CREATE TYPE "HomepageRevisionStatus" AS ENUM ('DRAFT', 'PUBLISHED');

CREATE TABLE "HomepageRevision" (
    "id" TEXT NOT NULL,
    "siteId" TEXT NOT NULL,
    "number" INTEGER NOT NULL,
    "status" "HomepageRevisionStatus" NOT NULL DEFAULT 'DRAFT',
    "headline" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "HomepageRevision_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "Site" ADD COLUMN "liveRevisionId" TEXT;

CREATE UNIQUE INDEX "HomepageRevision_siteId_id_key" ON "HomepageRevision"("siteId", "id");
CREATE UNIQUE INDEX "HomepageRevision_siteId_number_key" ON "HomepageRevision"("siteId", "number");
CREATE UNIQUE INDEX "Site_id_liveRevisionId_key" ON "Site"("id", "liveRevisionId");

ALTER TABLE "HomepageRevision" ADD CONSTRAINT "HomepageRevision_siteId_fkey"
    FOREIGN KEY ("siteId") REFERENCES "Site"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "Site" ADD CONSTRAINT "Site_id_liveRevisionId_fkey"
    FOREIGN KEY ("id", "liveRevisionId") REFERENCES "HomepageRevision"("siteId", "id")
    ON DELETE NO ACTION ON UPDATE NO ACTION;
