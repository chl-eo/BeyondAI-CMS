import { notFound } from "next/navigation";
import { Homepage } from "@/components/homepage";
import { readPublicAnnouncements } from "@/server/announcements/service";
import { getDatabase } from "@/server/db";
import { readPublishedHomepage } from "@/server/homepage/read";

export const dynamic = "force-dynamic";

export default async function Home() {
  const database = getDatabase();
  const [homepage, announcements] = await Promise.all([
    readPublishedHomepage(database),
    readPublicAnnouncements(database),
  ]);
  if (!homepage) notFound();

  return (
    <Homepage
      name={homepage.name}
      headline={homepage.headline}
      content={homepage.content}
      welcomePhotoAssetId={homepage.welcomePhotoAssetId}
      photoAssetId={homepage.photoAssetId}
      announcements={announcements}
    />
  );
}
