import type { ReactNode } from "react";

export function DashboardHeader({ title, section, name, role }: {
  title: string; section: string; name: string; role: string;
}) {
  return (
    <header className="flex flex-wrap items-start justify-between gap-6">
      <div>
        <p className="text-sm font-medium text-neutral-600">Staff / {section}</p>
        <h1 className="mt-1 text-3xl font-semibold tracking-tight">{title}</h1>
      </div>
      <div className="hidden min-w-52 bg-neutral-100 p-4 text-sm lg:block">
        <p className="font-semibold">{name}</p>
        <p className="mt-1 text-neutral-600">{role}</p>
      </div>
    </header>
  );
}

export function DashboardSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-8">
      <h2 className="mb-3 text-xl font-semibold">{title}</h2>
      {children}
    </section>
  );
}

export function LiveHomepage({ revision }: { revision: { number: number; headline: string } | null }) {
  return (
    <DashboardSection title="Live homepage">
      <div className="border border-neutral-300 p-4">
        {revision ? (
          <>
            <p className="text-sm font-medium text-neutral-600">Revision {revision.number} · Published</p>
            <p className="mt-2 wrap-anywhere">{revision.headline}</p>
          </>
        ) : <p className="text-neutral-600">No homepage has been published.</p>}
      </div>
    </DashboardSection>
  );
}
