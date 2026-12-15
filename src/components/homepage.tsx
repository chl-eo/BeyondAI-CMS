import { HomepageHeading } from "./homepage-heading";

export function Homepage({ name, headline }: { name: string; headline: string }) {
  return (
    <main className="mx-auto max-w-5xl px-6 py-16 sm:px-10 sm:py-24">
      <HomepageHeading name={name} headline={headline} />
    </main>
  );
}
