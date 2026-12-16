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
      <button
        type="button"
        onClick={signOut}
        disabled={pending}
        className="w-full rounded-[10px] border border-[#CBD2DC] bg-white px-3.5 py-2 text-xs font-semibold text-[#4B5565] transition hover:bg-[#F7F8FA] hover:text-[#162032] disabled:opacity-60"
      >
        {pending ? "Signing out…" : "Sign out"}
      </button>
      {message && (
        <p role="alert" className="mt-2 text-xs font-medium text-[#863846]">
          {message}
        </p>
      )}
    </div>
  );
}
