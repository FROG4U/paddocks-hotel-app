"use client";

import { useActionState } from "react";
import { changeMyPasswordAction } from "@/lib/team-actions";

type Result = { ok?: string; error?: string } | null;

export default function PasswordForm() {
  const [state, action, pending] = useActionState(changeMyPasswordAction, null as Result);

  const field =
    "w-full border border-black/15 rounded-md px-3 py-2 bg-white focus:outline-none focus:ring-2 focus:ring-navy";

  return (
    <form action={action} className="space-y-4 max-w-sm">
      {state?.error && (
        <p className="rounded-md bg-red-600 text-white text-sm px-3 py-2">{state.error}</p>
      )}
      {state?.ok && (
        <p className="rounded-md bg-green-600 text-white text-sm px-3 py-2">✓ {state.ok}</p>
      )}

      <label className="block">
        <span className="block text-sm font-medium text-navy mb-1">Your current password</span>
        <input name="current" type="password" required autoComplete="current-password" className={field} />
      </label>

      <label className="block">
        <span className="block text-sm font-medium text-navy mb-1">New password</span>
        <input name="next" type="password" required minLength={10} autoComplete="new-password" className={field} />
        <span className="block text-xs text-ink/50 mt-1">
          At least 10 characters. Three unrelated words is easier to remember and harder to guess
          than one word with numbers on the end.
        </span>
      </label>

      <label className="block">
        <span className="block text-sm font-medium text-navy mb-1">Type the new one again</span>
        <input name="confirm" type="password" required minLength={10} autoComplete="new-password" className={field} />
      </label>

      <button type="submit" disabled={pending}
        className="bg-navy text-white font-semibold rounded-md px-6 py-2.5 hover:bg-navy/90 disabled:opacity-60">
        {pending ? "Changing…" : "Change password"}
      </button>
    </form>
  );
}
