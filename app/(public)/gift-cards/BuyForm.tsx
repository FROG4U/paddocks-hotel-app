"use client";

import { useState } from "react";

const field =
  "w-full border border-black/15 rounded-lg px-3 py-2.5 bg-white focus:outline-none focus:ring-2 focus:ring-navy";

export default function BuyForm({
  amounts, occasions, canBuy, phone,
}: {
  amounts: number[]; occasions: string[]; canBuy: boolean; phone: string;
}) {
  const [amount, setAmount] = useState(amounts[1]);
  const [custom, setCustom] = useState("");
  const [delivery, setDelivery] = useState<"now" | "self">("now");
  const [form, setForm] = useState({
    buyerName: "", buyerEmail: "", toName: "", toEmail: "", message: "", occasion: "", sendOn: "",
  });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const chosen = custom ? Math.round(parseFloat(custom) * 100) || 0 : amount;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setError("");
    setBusy(true);
    try {
      const res = await fetch("/api/gift-cards", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ amount: chosen, delivery, ...form }),
      });
      const data = await res.json();
      if (data.url) { window.location.href = data.url; return; }
      setError(data.error || "Something went wrong. Please try again.");
    } catch {
      setError(`Could not connect. Please try again, or call us on ${phone}.`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-7">
      {!canBuy && (
        <p className="rounded-lg bg-amber-100 border border-amber-300 text-amber-900 text-sm px-4 py-3">
          Buying online is not switched on just yet. Please call us on{" "}
          <a href={`tel:${phone.replace(/\s/g, "")}`} className="underline font-semibold">{phone}</a>{" "}
          and we will arrange a gift card for you.
        </p>
      )}

      {/* Amount */}
      <fieldset>
        <legend className="font-display text-xl text-navy mb-3">How much?</legend>
        <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
          {amounts.map((a) => (
            <button key={a} type="button"
              onClick={() => { setAmount(a); setCustom(""); }}
              className={`rounded-lg border py-3 font-semibold transition ${
                !custom && amount === a
                  ? "border-navy bg-navy text-white"
                  : "border-black/15 bg-white text-navy hover:border-navy/40"
              }`}>
              £{a / 100}
            </button>
          ))}
        </div>
        <label className="block mt-3">
          <span className="block text-sm text-ink/60 mb-1">Or another amount</span>
          <div className="relative max-w-[200px]">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-ink/50">£</span>
            <input value={custom} onChange={(e) => setCustom(e.target.value.replace(/[^\d.]/g, ""))}
              inputMode="decimal" placeholder="75" className={`${field} pl-7`} />
          </div>
        </label>
      </fieldset>

      {/* Who it is for */}
      <fieldset>
        <legend className="font-display text-xl text-navy mb-3">Who is it for?</legend>
        <div className="flex flex-wrap gap-2 mb-4">
          {(["now", "self"] as const).map((d) => (
            <button key={d} type="button" onClick={() => setDelivery(d)}
              className={`rounded-lg border px-4 py-2.5 text-sm font-medium transition ${
                delivery === d ? "border-navy bg-navy text-white" : "border-black/15 bg-white text-navy"
              }`}>
              {d === "now" ? "Email it to them" : "Send it to me, I will pass it on"}
            </button>
          ))}
        </div>

        {delivery === "now" && (
          <div className="grid gap-3 sm:grid-cols-2">
            <input className={field} placeholder="Their name" required maxLength={120}
              value={form.toName} onChange={(e) => setForm({ ...form, toName: e.target.value })} />
            <input className={field} type="email" placeholder="Their email address" required maxLength={200}
              value={form.toEmail} onChange={(e) => setForm({ ...form, toEmail: e.target.value })} />
            <label className="sm:col-span-2 block">
              <span className="block text-sm text-ink/60 mb-1">Send it on (leave empty to send straight away)</span>
              <input className={field} type="date" value={form.sendOn}
                min={new Date().toISOString().slice(0, 10)}
                onChange={(e) => setForm({ ...form, sendOn: e.target.value })} />
            </label>
          </div>
        )}

        <div className="grid gap-3 sm:grid-cols-2 mt-3">
          <label className="block">
            <span className="block text-sm text-ink/60 mb-1">Occasion</span>
            <select className={field} value={form.occasion}
              onChange={(e) => setForm({ ...form, occasion: e.target.value })}>
              {occasions.map((o) => <option key={o} value={o}>{o || "No occasion"}</option>)}
            </select>
          </label>
          <label className="block sm:col-span-2">
            <span className="block text-sm text-ink/60 mb-1">A message on the card</span>
            <textarea className={field} rows={3} maxLength={500} value={form.message}
              onChange={(e) => setForm({ ...form, message: e.target.value })}
              placeholder="Enjoy a weekend away, with love from us both" />
          </label>
        </div>
      </fieldset>

      {/* Who is buying */}
      <fieldset>
        <legend className="font-display text-xl text-navy mb-3">And you are?</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          <input className={field} placeholder="Your name" required maxLength={120}
            value={form.buyerName} onChange={(e) => setForm({ ...form, buyerName: e.target.value })} />
          <input className={field} type="email" placeholder="Your email address" required maxLength={200}
            value={form.buyerEmail} onChange={(e) => setForm({ ...form, buyerEmail: e.target.value })} />
        </div>
      </fieldset>

      {error && <p className="rounded-lg bg-accent text-white text-sm px-4 py-3">{error}</p>}

      <div className="border-t border-black/10 pt-5 flex flex-wrap items-center gap-4">
        <p className="text-lg text-navy">
          Total <strong className="font-display text-2xl">£{(chosen / 100).toFixed(2).replace(/\.00$/, "")}</strong>
        </p>
        <button type="submit" disabled={busy || !canBuy || chosen <= 0}
          className="bg-navy text-white font-semibold rounded-lg px-7 py-3 hover:bg-navy/90 disabled:opacity-50">
          {busy ? "Taking you to payment…" : "Buy this gift card"}
        </button>
        <p className="text-xs text-ink/50 w-full">
          Paid securely by card. Valid for two years, towards a room, a meal or an occasion.
        </p>
      </div>
    </form>
  );
}
