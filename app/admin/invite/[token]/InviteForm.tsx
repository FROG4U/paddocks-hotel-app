"use client";

import { useActionState } from "react";
import { acceptInviteAction } from "@/lib/team-actions";

export default function InviteForm({ token }: { token: string }) {
  const [state, action, pending] = useActionState(acceptInviteAction, null as { error?: string } | null);

  return (
    <form action={action} className="mt-6">
      <input type="hidden" name="token" value={token} />

      {state?.error && (
        <p className="mb-4 text-sm text-white bg-accent rounded px-3 py-2">{state.error}</p>
      )}

      <label className="block text-sm font-medium mb-1">Your name</label>
      <input name="name" required autoComplete="name"
        className="w-full border border-black/15 rounded-md px-3 py-2 mb-4 focus:outline-none focus:ring-2 focus:ring-navy" />

      <label className="block text-sm font-medium mb-1">Choose a password</label>
      <input name="password" type="password" required minLength={8} autoComplete="new-password"
        className="w-full border border-black/15 rounded-md px-3 py-2 mb-1 focus:outline-none focus:ring-2 focus:ring-navy" />
      <p className="text-xs text-ink/50 mb-4">At least 8 characters. Nobody at the hotel can see it.</p>

      <label className="block text-sm font-medium mb-1">Type it again</label>
      <input name="confirm" type="password" required minLength={8} autoComplete="new-password"
        className="w-full border border-black/15 rounded-md px-3 py-2 mb-6 focus:outline-none focus:ring-2 focus:ring-navy" />

      <button type="submit" disabled={pending}
        className="w-full bg-navy text-white font-semibold rounded-md py-2.5 hover:bg-navy/90 disabled:opacity-60">
        {pending ? "Setting up…" : "Create my account"}
      </button>
    </form>
  );
}
