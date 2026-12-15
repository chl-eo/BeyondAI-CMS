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
    <main className="mx-auto max-w-md px-6 py-16">
      <Link href="/" className="text-sm font-medium text-neutral-600">Mindspire University</Link>
      <h1 className="mt-8 text-3xl font-semibold tracking-tight">Staff sign-in</h1>
      <SignInForm />
    </main>
  );
}
