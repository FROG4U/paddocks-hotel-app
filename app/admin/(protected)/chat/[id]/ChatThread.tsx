"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";

type Msg = { role: string; text: string; createdAt: string };
type Convo = {
  id: string; visitorName: string; visitorEmail: string; visitorPhone: string;
  topic: string; humanJoined: boolean; live: boolean; messages: Msg[];
};

function clock(iso: string) {
  return new Date(iso).toLocaleTimeString("en-GB", {
    timeZone: "Europe/London", hour: "2-digit", minute: "2-digit",
  });
}

/**
 * One conversation, with a box to reply in.
 *
 * Polled every few seconds rather than held open on a socket: the hotel has
 * a handful of chats a week, and a socket would be a server to keep alive
 * for no gain.
 */
export default function ChatThread({ id }: { id: string }) {
  const [c, setC] = useState<Convo | null>(null);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [note, setNote] = useState("");
  const endRef = useRef<HTMLDivElement>(null);
  const boxRef = useRef<HTMLTextAreaElement>(null);

  const load = useCallback(async () => {
    const r = await fetch(`/api/admin/chat?conversationId=${id}`, { cache: "no-store" });
    if (r.ok) setC(await r.json());
  }, [id]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    const t = setInterval(load, 4000);
    return () => clearInterval(t);
  }, [load]);
  useEffect(() => { endRef.current?.scrollIntoView({ block: "end" }); }, [c?.messages.length]);

  async function send() {
    const text = draft.trim();
    if (!text || sending) return;
    setSending(true);
    setDraft("");
    // Show it straight away; the poll will confirm it.
    setC((prev) => prev ? { ...prev, humanJoined: true, messages: [...prev.messages,
      { role: "hotel", text, createdAt: new Date().toISOString() }] } : prev);
    const res = await fetch("/api/admin/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ conversationId: id, message: text }),
    }).then((r) => r.json()).catch(() => ({}));
    if (res?.emailed) setNote("They had left the page, so we emailed your reply instead.");
    setSending(false);
    boxRef.current?.focus();
    load();
  }

  if (!c) return <p className="text-sm text-ink/50">Opening the chat…</p>;

  return (
    <div className="flex flex-col h-[calc(100dvh-13rem)] md:h-[calc(100dvh-10rem)]">
      {/* Who it is */}
      <div className="bg-white rounded-t-xl border border-black/10 px-4 py-3">
        <div className="flex items-center gap-2 flex-wrap">
          <Link href="/admin/chat" className="text-sm text-ink/50 hover:text-navy md:hidden">← All</Link>
          <span className="font-semibold text-navy">{c.visitorName || "Website visitor"}</span>
          {c.live ? (
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-green-700
                             bg-green-100 rounded-full px-2 py-0.5">
              <span className="w-1.5 h-1.5 rounded-full bg-green-600 animate-pulse" />
              On the site now
            </span>
          ) : (
            <span className="text-xs text-ink/40 bg-black/[0.04] rounded-full px-2 py-0.5">Away</span>
          )}
          {c.topic && <span className="text-xs text-ink/50">· {c.topic}</span>}
        </div>
        <p className="text-xs text-ink/55 mt-1 flex flex-wrap gap-x-3">
          {c.visitorPhone && <a href={`tel:${c.visitorPhone.replace(/\s/g, "")}`} className="underline">{c.visitorPhone}</a>}
          {c.visitorEmail && <a href={`mailto:${c.visitorEmail}`} className="underline">{c.visitorEmail}</a>}
        </p>
      </div>

      {/* What has been said */}
      <div className="flex-1 overflow-y-auto bg-cream/40 border-x border-black/10 px-3 py-4 space-y-3">
        {c.messages.map((m, i) => {
          const mine = m.role === "hotel";
          const bot = m.role === "assistant";
          return (
            <div key={i} className={`flex ${mine || bot ? "justify-end" : "justify-start"}`}>
              <div className={`max-w-[80%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed ${
                mine ? "bg-navy text-white"
                : bot ? "bg-white border border-black/10 text-ink/75"
                : "bg-white border border-black/10 text-ink"
              }`}>
                {bot && <p className="text-[10px] uppercase tracking-wide text-ink/40 mb-1">Assistant</p>}
                <p className="whitespace-pre-wrap">{m.text}</p>
                <p className={`text-[10px] mt-1 ${mine ? "text-white/50" : "text-ink/35"}`}>
                  {clock(m.createdAt)}
                </p>
              </div>
            </div>
          );
        })}
        <div ref={endRef} />
      </div>

      {/* Reply */}
      <div className="bg-white rounded-b-xl border border-black/10 p-3">
        {note && <p className="text-xs text-green-700 mb-2">{note}</p>}
        {!c.humanJoined && (
          <p className="text-xs text-ink/50 mb-2">
            The assistant is answering. Send anything and it stops, leaving the conversation to you.
          </p>
        )}
        <div className="flex gap-2 items-end">
          <textarea ref={boxRef} rows={1} value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); }
            }}
            placeholder="Write a reply…"
            className="flex-1 resize-none border border-black/15 rounded-xl px-3 py-2.5 max-h-32
                       focus:outline-none focus:ring-2 focus:ring-navy" />
          <button onClick={send} disabled={sending || !draft.trim()}
            className="bg-navy text-white font-semibold rounded-xl px-4 py-2.5 disabled:opacity-40">
            Send
          </button>
        </div>
      </div>
    </div>
  );
}
