"use client";

import { useState } from "react";
import { authClient } from "@/features/auth/client";

export function SignOutButton() {
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");

  async function signOut() {
    setPending(true);
    setMessage("");
    try {
      const result = await authClient.signOut();
      if (result.error) throw new Error("Sign-out failed.");
      window.location.replace("/staff/sign-in");
    } catch {
      setPending(false);
      setMessage("Could not sign out. Please try again.");
    }
  }

  return (
    <div>
      <button type="button" onClick={signOut} disabled={pending}
        className="w-full rounded border border-neutral-400 bg-white px-4 py-3 text-sm font-medium disabled:opacity-60">
        {pending ? "Signing out…" : "Sign out"}
      </button>
      {message && <p role="alert" className="mt-3 text-sm">{message}</p>}
    </div>
  );
}
