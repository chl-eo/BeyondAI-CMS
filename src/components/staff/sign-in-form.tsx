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
        setMessage(result.error.status === 429
          ? "Too many attempts. Please try again in a minute."
          : "Sign-in failed. Check your email and password and try again.");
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
    <form onSubmit={signIn} className="mt-8 grid gap-5">
      <label className="grid gap-2 text-sm font-medium">
        Staff email
        <input name="email" type="email" autoComplete="username" required
          className="rounded border border-neutral-400 px-3 py-3 text-base" />
      </label>
      <label className="grid gap-2 text-sm font-medium">
        Password
        <input name="password" type="password" autoComplete="current-password" required maxLength={128}
          className="rounded border border-neutral-400 px-3 py-3 text-base" />
      </label>
      {message && <p role="alert" className="text-sm font-medium">{message}</p>}
      <button type="submit" disabled={pending}
        className="rounded bg-neutral-900 px-4 py-3 font-medium text-white disabled:opacity-60">
        {pending ? "Signing in…" : "Sign in"}
      </button>
    </form>
  );
}
