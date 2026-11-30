"use client";

import { useState } from "react";

/** For the buyer who chose to hand it over themselves. */
export default function ShareCard({
  code, toName, buyerName, url, hotel,
}: { code: string; toName: string; buyerName: string; url: string; hotel: string }) {
  const [copied, setCopied] = useState(false);
  const [to, setTo] = useState({ name: "", email: "" });
  const [state, setState] = useState<"idle" | "sending" | "sent">("idle");
  const [error, setError] = useState("");

  async function emailIt(e: React.FormEvent) {
    e.preventDefault();
    if (state === "sending") return;
    setError("");
    setState("sending");
    try {
      const r = await fetch(`/api/gift-cards/${code}/send`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ toEmail: to.email, toName: to.name }),
      });
      const data = await r.json();
      if (!r.ok) { setError(data.error || "That did not send."); setState("idle"); return; }
      setState("sent");
    } catch {
      setError("Could not connect. Please try again.");
      setState("idle");
    }
  }
  // The link comes from the server. Reading window.location while rendering
  // made the markup differ between server and browser, which React rightly
  // complained about.
  const text = `${buyerName} has sent you a gift card for ${hotel}. Open it here: ${url}`;

  return (
    <div className="mt-4 rounded-xl border border-black/10 bg-white p-4 print:hidden">
      <p className="text-sm font-medium text-navy mb-2">
        {toName ? `Send it to ${toName}` : "Send it on"}
      </p>
      <div className="flex flex-wrap gap-2">
        <button type="button"
          onClick={() => {
            navigator.clipboard?.writeText(url).then(() => {
              setCopied(true);
              setTimeout(() => setCopied(false), 2200);
            });
          }}
          className="text-sm font-semibold border border-navy/25 text-navy rounded-lg px-4 py-2 hover:bg-navy/5">
          {copied ? "Link copied" : "Copy the link"}
        </button>
        <a href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noopener"
          className="text-sm font-semibold border border-navy/25 text-navy rounded-lg px-4 py-2 hover:bg-navy/5">
          WhatsApp
        </a>
        <a href={`sms:?&body=${encodeURIComponent(text)}`}
          className="text-sm font-semibold border border-navy/25 text-navy rounded-lg px-4 py-2 hover:bg-navy/5">
          Text message
        </a>
        <button type="button" onClick={() => window.print()}
          className="text-sm font-semibold border border-navy/25 text-navy rounded-lg px-4 py-2 hover:bg-navy/5">
          Print it
        </button>
      </div>
      <p className="text-xs text-ink/50 mt-2">Code {code}</p>

      <div className="mt-4 pt-4 border-t border-black/10">
        {state === "sent" ? (
          <p className="text-sm text-green-700">
            Sent to {to.email}. They will get the gift card by email, with the code and the
            QR code on it.
          </p>
        ) : (
          <form onSubmit={emailIt} className="space-y-2">
            <p className="text-sm font-medium text-navy">Or email it straight to them</p>
            {error && <p className="text-sm text-white bg-accent rounded px-3 py-2">{error}</p>}
            <div className="grid gap-2 sm:grid-cols-2">
              <input value={to.name} onChange={(e) => setTo({ ...to, name: e.target.value })}
                placeholder="Their name" maxLength={120}
                className="border border-black/15 rounded-lg px-3 py-2 text-sm" />
              <input value={to.email} onChange={(e) => setTo({ ...to, email: e.target.value })}
                type="email" required placeholder="Their email address" maxLength={200}
                className="border border-black/15 rounded-lg px-3 py-2 text-sm" />
            </div>
            <button type="submit" disabled={state === "sending"}
              className="bg-navy text-white text-sm font-semibold rounded-lg px-4 py-2 disabled:opacity-60">
              {state === "sending" ? "Sending…" : "Send it to them"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
