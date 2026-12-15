import { notFound } from "next/navigation";
import { Homepage } from "@/components/homepage";
import { getDatabase } from "@/server/db";
import { readPublishedHomepage } from "@/server/homepage/read";

export const dynamic = "force-dynamic";

export default async function Home() {
  const homepage = await readPublishedHomepage(getDatabase());
  if (!homepage) notFound();

  return <Homepage name={homepage.name} headline={homepage.headline} content={homepage.content} />;
}
