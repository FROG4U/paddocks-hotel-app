"use client";

import { useState } from "react";

export default function CopyLink({ url }: { url: string }) {
  const [done, setDone] = useState(false);
  return (
    <div className="flex flex-wrap items-center gap-2">
      <input readOnly value={url} onFocus={(e) => e.currentTarget.select()}
        className="flex-1 min-w-[240px] text-xs font-mono border border-black/15 rounded px-2.5 py-2 bg-cream/50" />
      <button type="button"
        onClick={() => {
          navigator.clipboard?.writeText(url).then(() => {
            setDone(true);
            setTimeout(() => setDone(false), 2200);
          });
        }}
        className="text-xs font-semibold border border-navy/25 text-navy rounded px-3 py-2 hover:bg-navy/5">
        {done ? "Copied" : "Copy link"}
      </button>
    </div>
  );
}
