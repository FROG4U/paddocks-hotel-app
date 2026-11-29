"use client";

import { useState } from "react";

/** For the buyer who chose to hand it over themselves. */
export default function ShareCard({
  code, toName, buyerName, url, hotel,
}: { code: string; toName: string; buyerName: string; url: string; hotel: string }) {
  const [copied, setCopied] = useState(false);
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
    </div>
  );
}
