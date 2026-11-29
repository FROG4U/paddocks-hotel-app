"use client";

import { useCallback, useEffect, useRef, useState } from "react";

type Turn = { role: "user" | "assistant" | "hotel"; text: string };

type Props = {
  name: string;
  greeting: string;
  phone: string;
  email: string;
};

const STORAGE_KEY = "paddocks_chat";

/** What people actually come to the chat about. Picking one starts the form. */
const TOPICS = [
  "A room",
  "A table",
  "A wedding",
  "A party or event",
  "Something else",
];

export default function ChatWidget({ name, greeting, phone, email }: Props) {
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<"topic" | "details" | "chat">("topic");
  const [topic, setTopic] = useState("");
  const [form, setForm] = useState({ name: "", email: "", phone: "" });
  const [formError, setFormError] = useState("");

  const [turns, setTurns] = useState<Turn[]>([]);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [withPerson, setWithPerson] = useState(false);
  // Handed to the hotel and nobody has answered yet. Shown as a quiet line
  // rather than a bubble, so it does not look like a reply.
  const [awaitingReply, setAwaitingReply] = useState(false);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const lastSeen = useRef<string | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  // Carry the conversation between pages, so moving from Rooms to Contact
  // does not mean introducing yourself again.
  useEffect(() => {
    try {
      const saved = sessionStorage.getItem(STORAGE_KEY);
      if (saved) {
        const p = JSON.parse(saved) as {
          id: string | null; turns: Turn[]; step?: typeof step; seen?: string | null;
        };
        if (p.id) {
          setConversationId(p.id);
          setTurns(p.turns || []);
          setStep("chat");
          lastSeen.current = p.seen || null;
        }
      }
    } catch { /* private browsing */ }
  }, []);

  useEffect(() => {
    try {
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify({
        id: conversationId, turns, step, seen: lastSeen.current,
      }));
    } catch { /* private browsing */ }
  }, [conversationId, turns, step]);

  useEffect(() => {
    if (open) endRef.current?.scrollIntoView({ block: "end" });
  }, [turns, open, sending]);

  // Listen for the hotel answering. Only while the window is open: a closed
  // widget should not be polling the server all day.
  const poll = useCallback(async () => {
    if (!conversationId) return;
    try {
      const url = `/api/chat?conversationId=${conversationId}` +
        (lastSeen.current ? `&after=${encodeURIComponent(lastSeen.current)}` : "");
      const r = await fetch(url, { cache: "no-store" });
      if (!r.ok) return;
      const data = await r.json();
      if (data.humanJoined) setWithPerson(true);
      const fresh: { role: string; text: string; createdAt: string }[] = data.messages || [];
      if (fresh.length) {
        lastSeen.current = fresh[fresh.length - 1].createdAt;
        setTurns((t) => [...t, ...fresh.map((m) => ({ role: m.role as Turn["role"], text: m.text }))]);
        // Somebody said something, so stop telling them to hang on.
        if (fresh.some((m) => m.role === "hotel")) setAwaitingReply(false);
      }
    } catch { /* offline for a moment */ }
  }, [conversationId]);

  useEffect(() => {
    if (!open || !conversationId) return;
    const t = setInterval(poll, 5000);
    return () => clearInterval(t);
  }, [open, conversationId, poll]);

  async function start(e: React.FormEvent) {
    e.preventDefault();
    if (sending) return;
    setFormError("");
    setSending(true);
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "start", topic, ...form }),
      });
      const data = await res.json();
      if (!res.ok) { setFormError(data.error || "Please check your details."); return; }
      setConversationId(data.conversationId);
      lastSeen.current = new Date().toISOString();
      setTurns([{ role: "assistant", text: data.reply }]);
      setStep("chat");
    } catch {
      setFormError("Could not connect. Please try again, or call us.");
    } finally {
      setSending(false);
    }
  }

  async function send(message: string) {
    const text = message.trim();
    if (!text || sending) return;
    setDraft("");
    setTurns((t) => [...t, { role: "user", text }]);
    setSending(true);
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ conversationId, message: text }),
      });
      const data = await res.json();
      if (data.conversationId) setConversationId(data.conversationId);
      lastSeen.current = new Date().toISOString();
      if (data.reply) setTurns((t) => [...t, { role: "assistant", text: data.reply }]);
      if (data.waiting) setAwaitingReply(true);
      if (data.humanJoined) setWithPerson(true);
    } catch {
      setTurns((t) => [...t, {
        role: "assistant",
        text: `Sorry, I could not connect. Please call us on ${phone} or email ${email}.`,
      }]);
    } finally {
      setSending(false);
    }
  }

  const field =
    "w-full border border-black/15 rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-navy";

  return (
    <>
      {/* Launcher */}
      <button
        onClick={() => setOpen((o) => !o)}
        aria-label={open ? "Close chat" : `Chat with ${name}`}
        className="fixed bottom-5 right-5 z-50 w-14 h-14 rounded-xl bg-gold text-navy shadow-lg
          grid place-items-center hover:brightness-95 transition"
      >
        {open ? (
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        ) : (
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinejoin="round">
            <path d="M3 5.5A1.5 1.5 0 0 1 4.5 4h10A1.5 1.5 0 0 1 16 5.5v6A1.5 1.5 0 0 1 14.5 13H8l-3 3z" />
            <path d="M8 15.5V16a1.5 1.5 0 0 0 1.5 1.5H16l3 3v-3h.5A1.5 1.5 0 0 0 21 16v-6a1.5 1.5 0 0 0-1.5-1.5H19" />
          </svg>
        )}
      </button>

      {/* Panel */}
      {open && (
        <div className="fixed z-50 bottom-24 right-5 left-5 sm:left-auto sm:w-[380px]
          max-h-[72vh] flex flex-col rounded-xl overflow-hidden shadow-2xl bg-white">
          <header className="bg-navy text-white px-5 py-4">
            <p className="font-display text-lg">{name}</p>
            <p className="text-xs text-white/60">
              {withPerson
                ? "You are talking to the hotel"
                : awaitingReply
                  ? "Your message is with the hotel"
                  : "Ask about rooms, dining, events and the local area"}
            </p>
          </header>

          {/* 1. What is it about? */}
          {step === "topic" && (
            <div className="px-4 py-4 space-y-2 bg-cream/40 overflow-y-auto">
              <p className="text-sm text-ink/70 mb-1">{greeting}</p>
              <p className="text-sm font-medium text-navy pt-1">What can we help with?</p>
              {TOPICS.map((t) => (
                <button key={t}
                  onClick={() => { setTopic(t); setStep("details"); }}
                  className="block w-full text-left text-sm bg-white border border-gold/50 rounded-lg px-4 py-3
                             text-navy hover:bg-gold/10 transition">
                  {t}
                </button>
              ))}
            </div>
          )}

          {/* 2. Who are you? Asked once, so nobody is lost if they close the tab. */}
          {step === "details" && (
            <form onSubmit={start} className="px-4 py-4 space-y-3 bg-cream/40 overflow-y-auto">
              <button type="button" onClick={() => setStep("topic")}
                className="text-xs text-ink/50 hover:text-navy">← {topic}</button>
              <p className="text-sm text-ink/70">
                So we can get back to you if you have to dash off.
              </p>
              {formError && (
                <p className="text-sm text-white bg-accent rounded px-3 py-2">{formError}</p>
              )}
              <input className={field} placeholder="Your name" required maxLength={80}
                value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
              <input className={field} type="email" placeholder="Email address" maxLength={160}
                value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
              <input className={field} type="tel" placeholder="Or a phone number" maxLength={40}
                value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
              <p className="text-[11px] text-ink/50">
                We only use these to reply to you.
              </p>
              <button type="submit" disabled={sending}
                className="w-full bg-navy text-white font-semibold rounded-lg py-2.5 text-sm disabled:opacity-60">
                {sending ? "Starting…" : "Start chatting"}
              </button>
            </form>
          )}

          {/* 3. The conversation */}
          {step === "chat" && (
            <>
              <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3 bg-cream/40">
                {turns.map((t, i) => <Bubble key={i} role={t.role}>{t.text}</Bubble>)}
                {sending && !awaitingReply && (
                  <Bubble role="assistant"><span className="opacity-60">Typing...</span></Bubble>
                )}
                {awaitingReply && !sending && (
                  <p className="text-center text-[11px] text-ink/45 py-1">
                    <span className="inline-block w-1.5 h-1.5 rounded-full bg-green-500 align-middle mr-1.5 animate-pulse" />
                    Sent. Waiting for the hotel to reply.
                  </p>
                )}
                <div ref={endRef} />
              </div>

              <form
                onSubmit={(e) => { e.preventDefault(); send(draft); }}
                className="border-t border-black/10 p-3 flex gap-2 bg-white"
              >
                <input
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder="Write a message..."
                  maxLength={2000}
                  className="flex-1 border border-black/15 rounded-lg px-3 py-2.5 text-sm
                    focus:outline-none focus:ring-2 focus:ring-navy"
                />
                <button type="submit" disabled={sending || !draft.trim()}
                  className="bg-gold text-navy font-semibold rounded-lg px-4 text-sm disabled:opacity-50">
                  Send
                </button>
              </form>

              <p className="text-[11px] text-center text-ink/50 pb-3 px-4 bg-white">
                {withPerson
                  ? <>Someone from the hotel is replying here. You can also call{" "}
                      <a href={`tel:${phone.replace(/\s/g, "")}`} className="underline">{phone}</a>.</>
                  : awaitingReply
                    ? <>Keep this window open and the reply will appear here. For anything urgent, call{" "}
                        <a href={`tel:${phone.replace(/\s/g, "")}`} className="underline">{phone}</a>.</>
                    : <>You are chatting with an AI assistant. For bookings please call{" "}
                        <a href={`tel:${phone.replace(/\s/g, "")}`} className="underline">{phone}</a>.</>}
              </p>
            </>
          )}
        </div>
      )}
    </>
  );
}

function Bubble({ role, children }: { role: Turn["role"]; children: React.ReactNode }) {
  const mine = role === "user";
  const hotel = role === "hotel";
  return (
    <div className={`flex ${mine ? "justify-end" : "justify-start"}`}>
      <div className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed whitespace-pre-line
        ${mine
          ? "bg-navy text-white rounded-br-sm"
          : hotel
            ? "bg-green-50 text-ink border border-green-300 rounded-bl-sm"
            : "bg-white text-ink border border-black/5 rounded-bl-sm"}`}>
        {hotel && (
          <span className="block text-[10px] uppercase tracking-wide text-green-700 font-semibold mb-1">
            The Paddocks
          </span>
        )}
        {children}
      </div>
    </div>
  );
}
