"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { StartDraftResult } from "@/server/homepage/draft";

export function StartDraftButton({
  label,
  replacePending = false,
  confirmMessage,
}: {
  label: string;
  replacePending?: boolean;
  confirmMessage?: string;
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function start() {
    if (pending) return;
    if (confirmMessage && !window.confirm(confirmMessage)) return;
    setPending(true);
    setError("");
    try {
      const response = await fetch("/api/staff/homepage/start-draft", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirmed: true, replacePending }),
      });
      const result: StartDraftResult | { message?: string } = await response.json();
      if (response.ok && "kind" in result && (result.kind === "created" || result.kind === "existing")) {
        router.refresh();
        return;
      }
      setError(("message" in result && result.message) || "Could not start a new draft.");
    } catch {
      setError("Could not start a new draft. Please try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div>
      <button
        type="button"
        disabled={pending}
        onClick={start}
        className="rounded-[10px] bg-[#1E3A5F] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#152B47] disabled:opacity-50"
      >
        {pending ? "Creating draft…" : label}
      </button>
      {error && (
        <p role="alert" className="mt-3 rounded-[10px] border border-[#863846]/35 bg-[#F7ECEE]/60 px-3 py-2 text-sm font-medium text-[#863846]">
          {error}
        </p>
      )}
    </div>
  );
}
