import Link from "next/link";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { SignInForm } from "@/components/staff/sign-in-form";
import { isStaffRole } from "@/features/auth/roles";
import { staffHome } from "@/features/staff/navigation";
import { getAuth } from "@/server/auth";

export const dynamic = "force-dynamic";

export default async function SignInPage() {
  const session = await getAuth().api.getSession({ headers: await headers() });
  if (session && isStaffRole(session.user.role)) redirect(staffHome(session.user.role));

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center bg-[#F7F8FA] px-4 py-12 text-[#162032]">
      <div className="w-full max-w-[448px] rounded-[20px] border border-[#E4E7EC] bg-white p-8 shadow-[0_10px_28px_-4px_rgba(15,34,61,0.10)]">
        <div className="flex items-center gap-3">
          <Link
            href="/"
            aria-label="Mindspire University home"
            className="inline-flex h-9 w-9 items-center justify-center rounded-[10px] bg-[#1E3A5F] text-white transition hover:bg-[#152B47]"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path
                d="M5 18V6L12 12L19 6V18"
                stroke="#FFFFFF"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </Link>
        </div>

        <h1 className="mt-4 font-display text-xl font-semibold tracking-tight text-[#162032]">
          Mindspire Staff Sign-In
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-[#4B5565]">
          Sign in with your Editor or Reviewer account to manage homepage content, notices, and inquiries.
        </p>

        <SignInForm />

        <p className="mt-5 text-xs leading-relaxed text-[#697586]">
          Protected session · Separate Editor and Reviewer permissions enforced server-side.
        </p>
      </div>

      <Link
        href="/"
        className="mt-6 text-xs font-medium text-[#697586] transition hover:text-[#162032] hover:underline"
      >
        ← Back to Mindspire University
      </Link>
    </main>
  );
}
