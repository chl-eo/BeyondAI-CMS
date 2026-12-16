import type { ReactNode } from "react";
import { StatusPill } from "./status-pill";

export function DashboardHeader({ title, section, name, role }: {
  title: string; section: string; name: string; role: string;
}) {
  return (
    <header className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#E4E7EC] bg-white px-6 py-5 shadow-[0_2px_12px_rgba(15,34,61,0.04)]">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wider text-[#697586]">
          Staff / {section}
        </p>
        <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-[#162032] sm:text-[28px]">
          {title}
        </h1>
      </div>
      <div className="hidden items-center gap-3 rounded-xl border border-[#E4E7EC] bg-[#F7F8FA] px-4 py-2.5 text-sm lg:flex">
        <div className="text-right">
          <p className="text-xs font-semibold text-[#162032]">{name}</p>
          <p className="text-xs text-[#697586]">{role}</p>
        </div>
      </div>
    </header>
  );
}

export function DashboardSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-7">
      <h2 className="mb-3 font-display text-lg font-semibold text-[#162032]">{title}</h2>
      {children}
    </section>
  );
}

export function LiveHomepage({ revision }: { revision: { number: number; headline: string } | null }) {
  return (
    <DashboardSection title="Live homepage">
      <div className="rounded-2xl border border-[#E4E7EC] bg-white p-5 shadow-[0_2px_12px_rgba(15,34,61,0.04)]">
        {revision ? (
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0 flex-1 basis-56">
              <p className="text-xs font-semibold uppercase tracking-wide text-[#697586]">
                Revision {revision.number} · Published
              </p>
              <p className="mt-1.5 wrap-anywhere font-medium text-[#162032]">{revision.headline}</p>
            </div>
            <StatusPill label="Published / Live" tone="live" />
          </div>
        ) : (
          <p className="text-sm text-[#697586]">No homepage has been published.</p>
        )}
      </div>
    </DashboardSection>
  );
}
