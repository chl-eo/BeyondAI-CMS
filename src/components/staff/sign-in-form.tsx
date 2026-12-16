"use client";

import { useState, type FormEvent } from "react";
import { authClient } from "@/features/auth/client";

export function SignInForm() {
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setPending(true);
    setMessage("");
    try {
      const result = await authClient.signIn.email({
        email: String(form.get("email") || "").trim(),
        password: String(form.get("password") || ""),
        rememberMe: false,
      });
      if (result.error) {
        setMessage(
          result.error.status === 429
            ? "Too many attempts. Please try again in a minute."
            : "Sign-in failed. Check your email and password and try again.",
        );
      } else {
        window.location.replace("/staff");
      }
    } catch {
      setMessage("Sign-in failed. Please try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={signIn} className="mt-6 grid gap-5">
      <label className="grid gap-1.5 text-sm font-semibold text-[#162032]">
        Staff email
        <input
          name="email"
          type="email"
          autoComplete="username"
          placeholder="editor@mindspire.edu"
          required
          className="rounded-[10px] border border-[#CBD2DC] bg-white px-3.5 py-2.5 text-base font-normal text-[#162032] placeholder:text-[#697586] outline-none transition focus:border-[#1E3A5F] focus:ring-2 focus:ring-[#1E3A5F]/15"
        />
      </label>

      <label className="grid gap-1.5 text-sm font-semibold text-[#162032]">
        Password
        <input
          name="password"
          type="password"
          autoComplete="current-password"
          placeholder="••••••••••••"
          required
          maxLength={128}
          className="rounded-[10px] border border-[#CBD2DC] bg-white px-3.5 py-2.5 text-base font-normal text-[#162032] placeholder:text-[#697586] outline-none transition focus:border-[#1E3A5F] focus:ring-2 focus:ring-[#1E3A5F]/15"
        />
      </label>

      {message && (
        <p
          role="alert"
          className="rounded-[10px] border border-[#863846]/35 bg-[#F7ECEE]/60 px-3.5 py-2.5 text-sm font-medium text-[#863846]"
        >
          {message}
        </p>
      )}

      <button
        type="submit"
        disabled={pending}
        className="w-full rounded-[10px] bg-[#1E3A5F] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#152B47] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E3A5F] disabled:opacity-60"
      >
        {pending ? "Signing in…" : "Sign in"}
      </button>
    </form>
  );
}
