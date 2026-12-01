import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { money } from "@/lib/booking";
import { stripeConfigured } from "@/lib/stripe";
import { emailConfigured } from "@/lib/email";
import { AMOUNTS, MAX, MIN, OCCASIONS, cardState, stateLabel } from "@/lib/gift-cards";
import {
  issueGiftCardAction, redeemGiftCardAction, refundGiftCardAction,
  resendGiftCardAction, saveGiftTermsAction, voidGiftCardAction,
} from "@/lib/gift-card-actions";
import { Card, ErrorBanner, SavedBanner, Text, TextArea } from "@/components/admin/fields";

export const dynamic = "force-dynamic";

const PILL: Record<string, string> = {
  active: "bg-green-100 text-green-800",
  pending: "bg-amber-100 text-amber-800",
  used: "bg-black/[0.06] text-ink/55",
  void: "bg-red-100 text-red-700",
  expired: "bg-black/[0.06] text-ink/55",
};

const TABS = [
  { key: "inuse", label: "In use" },
  { key: "spent", label: "Spent & cancelled" },
  { key: "sell", label: "Sell a card" },
  { key: "settings", label: "Settings" },
];

function day(d: Date) {
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

export default async function GiftCardsAdminPage({
  searchParams,
}: {
  searchParams: Promise<{ ok?: string; error?: string; tab?: string }>;
}) {
  const sp = await searchParams;
  const tab = ["spent", "sell", "settings"].includes(sp.tab || "") ? sp.tab! : "inuse";
  const settings = await prisma.siteSettings.findUnique({
    where: { id: 1 }, select: { giftCardTerms: true },
  });
  const cards = await prisma.giftCard.findMany({
    orderBy: { createdAt: "desc" },
    take: 200,
    include: { entries: { orderBy: { createdAt: "desc" }, take: 8 } },
  });

  const live = cards.filter((c) => ["active", "pending"].includes(cardState(c)));
  const shown = tab === "spent"
    ? cards.filter((c) => !["active", "pending"].includes(cardState(c)))
    : live;
  const owed = live.reduce((sum, c) => sum + c.balance, 0);
  const soldThisYear = cards
    .filter((c) => c.status !== "pending" && c.status !== "void" && c.createdAt.getFullYear() === new Date().getFullYear())
    .reduce((sum, c) => sum + c.initial, 0);

  return (
    <>
      <h1 className="font-display text-[26px] sm:text-3xl text-navy mb-1">Gift Cards</h1>
      <p className="text-ink/60 mb-5">
        Each card is used in one go, with no change given.
      </p>

      <SavedBanner show={!!sp.ok} text={sp.ok} />
      <ErrorBanner message={sp.error} />

      <div className="flex gap-1 mb-6 text-sm overflow-x-auto -mx-4 px-4 sm:mx-0 sm:px-0
                      [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {TABS.map((t) => (
          <Link key={t.key} href={`/admin/gift-cards${t.key === "inuse" ? "" : `?tab=${t.key}`}`}
            className={`flex-none whitespace-nowrap px-3.5 py-2 rounded-md ${
              tab === t.key ? "bg-navy text-white font-medium" : "text-ink/60 hover:text-navy"
            }`}>
            {t.label}
            {t.key === "inuse" && live.length > 0 && (
              <span className={`ml-1.5 ${tab === t.key ? "text-white/70" : "text-ink/40"}`}>
                {live.length}
              </span>
            )}
          </Link>
        ))}
      </div>

      {(tab === "inuse" || tab === "spent") && (
      <div className="grid grid-cols-3 gap-2 sm:gap-4 mb-7">
        <div className="bg-white rounded-xl border border-black/10 p-3 sm:p-5">
          <p className="text-xl sm:text-3xl font-display text-navy">{live.length}</p>
          <p className="text-[11px] sm:text-sm text-ink/60 mt-0.5 leading-snug">cards in use</p>
        </div>
        <div className="bg-white rounded-xl border border-black/10 p-3 sm:p-5">
          <p className="text-xl sm:text-3xl font-display text-navy">{money(owed)}</p>
          <p className="text-[11px] sm:text-sm text-ink/60 mt-0.5 leading-snug">still to be spent</p>
        </div>
        <div className="bg-white rounded-xl border border-black/10 p-3 sm:p-5">
          <p className="text-xl sm:text-3xl font-display text-navy">{money(soldThisYear)}</p>
          <p className="text-[11px] sm:text-sm text-ink/60 mt-0.5 leading-snug">sold this year</p>
        </div>
      </div>
      )}

      {tab === "inuse" && (
      <Card title="A guest is using a gift card">
        <p className="text-sm text-ink/60 -mt-1">
          A card is used in one go and no change is given, so there is no amount to type.
          The whole value comes off their bill.
        </p>
        <form action={redeemGiftCardAction} className="grid gap-3 sm:grid-cols-4 sm:items-end">
          <div className="sm:col-span-2">
            <Text label="Their code" name="code" placeholder="PH-GIFT-K3Q9AX" required
              hint="Type it as they read it out, or scan the QR on their card. Dashes do not matter." />
          </div>
          <Text label="Booking reference (optional)" name="bookingRef" placeholder="PH-7K3Q9A" />
          <button className="bg-navy text-white font-semibold rounded-md px-5 py-2.5 hover:bg-navy/90">
            Use the whole card
          </button>
          <div className="sm:col-span-4">
            <Text label="What for (optional)" name="note" placeholder="Two nights, Standard Double" />
          </div>
        </form>
      </Card>
      )}

      {tab === "sell" && (
      <Card title="Sell a gift card here">
        <form action={issueGiftCardAction} className="grid gap-3 sm:grid-cols-2">
          <Text label="Amount" name="amount" required
            placeholder={`e.g. ${AMOUNTS.map((a) => a / 100).join(", ")}`} />
          <label className="block">
            <span className="block text-sm font-medium text-navy mb-1">Occasion</span>
            <select name="occasion"
              className="w-full border border-black/15 rounded-md px-3 py-2 bg-white focus:outline-none focus:ring-2 focus:ring-navy">
              {OCCASIONS.map((o) => <option key={o} value={o}>{o || "No occasion"}</option>)}
            </select>
          </label>
          <Text label="Who bought it" name="buyerName" required placeholder="Mr Peter Canavan" />
          <Text label="Their email (optional)" name="buyerEmail" placeholder="peter@example.com" />
          <Text label="Who it is for" name="toName" placeholder="Jane Canavan" />
          <Text label="Their email (optional)" name="toEmail"
            placeholder="jane@example.com" />
          <div className="sm:col-span-2">
            <TextArea label="Message on the card" name="message" rows={2}
              hint="Left blank if they did not ask for one. An email goes out only if you fill in the recipient's address." />
          </div>
          <div>
            <button className="bg-navy text-white font-semibold rounded-md px-5 py-2.5 hover:bg-navy/90">
              Create the card
            </button>
          </div>
        </form>
      </Card>
      )}

      {(tab === "inuse" || tab === "spent") && (
      <>
      <h2 className="font-display text-xl text-navy mt-8 mb-3">
        {tab === "inuse" ? `Cards in use (${shown.length})` : `Spent and cancelled (${shown.length})`}
      </h2>
      {shown.length === 0 ? (
        <p className="text-sm text-ink/50 bg-white rounded-xl border border-black/10 p-6">
          {tab === "inuse"
            ? "No cards waiting to be used."
            : "Nothing here yet. Cards appear once they have been used or cancelled."}
        </p>
      ) : (
        <ul className="bg-white rounded-xl border border-black/10 divide-y divide-black/5 overflow-hidden">
          {shown.map((c) => {
            const state = cardState(c);
            return (
              <li key={c.id}>
                <details>
                  <summary className="cursor-pointer list-none px-4 py-3 hover:bg-cream/60
                                      flex items-center gap-3 flex-wrap">
                    <span className="font-mono text-sm text-navy">{c.code}</span>
                    <span className={`text-[11px] font-semibold uppercase tracking-wide rounded px-1.5 py-0.5 ${PILL[state]}`}>
                      {stateLabel(state)}
                    </span>
                    <span className="text-sm text-ink/70">
                      {money(c.balance)}
                      {c.balance !== c.initial && <span className="text-ink/40"> of {money(c.initial)}</span>}
                    </span>
                    <span className="text-sm text-ink/50 truncate hidden sm:inline">
                      {c.buyerName}{c.toName ? ` → ${c.toName}` : ""}
                    </span>
                    <span className="ml-auto text-xs text-ink/40">{day(c.createdAt)}</span>
                  </summary>

                  <div className="px-4 pb-4 pt-1 bg-cream/30 border-t border-black/5 space-y-4">
                    <dl className="text-sm grid gap-1 sm:grid-cols-2">
                      <div><dt className="inline text-ink/55">Bought by </dt>
                        <dd className="inline text-navy">{c.buyerName} {c.buyerEmail && `(${c.buyerEmail})`}</dd></div>
                      <div><dt className="inline text-ink/55">For </dt>
                        <dd className="inline text-navy">{c.toName || "—"} {c.toEmail && `(${c.toEmail})`}</dd></div>
                      {c.occasion && <div><dt className="inline text-ink/55">Occasion </dt>
                        <dd className="inline text-navy">{c.occasion}</dd></div>}
                      {c.expiresAt && <div><dt className="inline text-ink/55">Valid until </dt>
                        <dd className="inline text-navy">{day(c.expiresAt)}</dd></div>}
                      <div className="sm:col-span-2"><dt className="inline text-ink/55">Sent </dt>
                        <dd className="inline text-navy">
                          {c.sentAt ? day(c.sentAt) : c.sendOn ? `due ${c.sendOn}` : "not sent"}
                        </dd></div>
                    </dl>

                    {c.message && (
                      <p className="text-sm text-ink/70 italic bg-white border border-black/10 rounded p-3">
                        &ldquo;{c.message}&rdquo;
                      </p>
                    )}

                    <div>
                      <p className="text-xs uppercase tracking-wide text-ink/45 mb-1.5">History</p>
                      <ul className="text-sm space-y-1">
                        {c.entries.map((e) => (
                          <li key={e.id} className="flex gap-2">
                            <span className={`tabular-nums w-20 shrink-0 ${e.amount < 0 ? "text-red-700" : e.amount > 0 ? "text-green-700" : "text-ink/40"}`}>
                              {e.amount === 0 ? "—" : (e.amount < 0 ? "-" : "+") + money(Math.abs(e.amount))}
                            </span>
                            <span className="text-ink/65">
                              {e.note}{e.bookingRef && ` · ${e.bookingRef}`}{e.byAdmin && ` · ${e.byAdmin}`}
                            </span>
                            <span className="ml-auto text-xs text-ink/35 shrink-0">{day(e.createdAt)}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    {state === "active" && (
                      <form action={redeemGiftCardAction}
                        className="rounded-lg border border-navy/20 bg-navy/[0.03] p-3">
                        <p className="text-xs font-semibold uppercase tracking-wide text-navy/70 mb-2">
                          Use this card - the whole {money(c.balance)}
                        </p>
                        <input type="hidden" name="code" value={c.code} />
                        <div className="flex flex-wrap items-end gap-2">
                          <div className="w-36">
                            <Text label="Booking ref" name="bookingRef" placeholder="PH-7K3Q9A" />
                          </div>
                          <div className="flex-1 min-w-[150px]">
                            <Text label="What for" name="note" placeholder="Two nights, dinner" />
                          </div>
                          <button className="bg-navy text-white text-sm font-semibold rounded-md px-4 py-2 hover:bg-navy/90">
                            Use the whole card
                          </button>
                        </div>
                        <p className="text-[11px] text-ink/50 mt-2">
                          No change is given, so only do this once they are spending at least {money(c.balance)}.
                        </p>
                      </form>
                    )}

                    <div className="flex flex-wrap gap-2 pt-1">
                      <a href={`/gift-cards/${c.code}`} target="_blank" rel="noopener"
                        className="text-xs font-semibold border border-navy/25 text-navy rounded px-3 py-1.5 hover:bg-navy/5">
                        Open the card
                      </a>
                      {c.toEmail && (
                        <form action={resendGiftCardAction}>
                          <input type="hidden" name="id" value={c.id} />
                          <button className="text-xs font-semibold border border-navy/25 text-navy rounded px-3 py-1.5 hover:bg-navy/5">
                            {c.sentAt ? "Send again" : "Send it now"}
                          </button>
                        </form>
                      )}
                      <form action={voidGiftCardAction}>
                        <input type="hidden" name="id" value={c.id} />
                        <button className="text-xs font-semibold border border-red-300 text-red-700 rounded px-3 py-1.5 hover:bg-red-50">
                          {c.status === "void" ? "Let it be used again" : "Cancel this card"}
                        </button>
                      </form>
                    </div>

                    {c.status === "used" && (
                      <form action={refundGiftCardAction} className="flex flex-wrap items-end gap-2 pt-2 border-t border-black/10">
                        <input type="hidden" name="code" value={c.code} />
                        <div className="flex-1 min-w-[180px]">
                          <Text label="Marked used by mistake?" name="note" placeholder="Why you are putting it back"
                            hint="This puts the card back to its full value. It is a correction, not change." />
                        </div>
                        <button className="text-xs font-semibold border border-navy/25 text-navy rounded px-3 py-2 hover:bg-navy/5">
                          Put the card back
                        </button>
                      </form>
                    )}

                  </div>
                </details>
              </li>
            );
          })}
        </ul>
      )}
      </>
      )}

      {tab === "settings" && (
        <>
          {!stripeConfigured() && (
            <div className="mb-5 rounded-md bg-amber-100 border border-amber-300 text-amber-900 text-sm px-4 py-3">
              Card payments are not connected, so nobody can buy a gift card on the website. The
              page tells them to ring you, and you can still sell one from the Sell a card tab.
            </div>
          )}
          {!emailConfigured() && (
            <div className="mb-5 rounded-md bg-amber-100 border border-amber-300 text-amber-900 text-sm px-4 py-3">
              Email is not sending, so gift cards cannot be emailed out. Open a card and send the
              guest its link yourself.
            </div>
          )}
          {stripeConfigured() && emailConfigured() && (
            <div className="mb-5 rounded-md bg-green-50 border border-green-300 text-green-900 text-sm px-4 py-3">
              Card payments and email are both connected, so gift cards can be bought on the
              website and are emailed out on their own.
            </div>
          )}

          <Card title="Terms and conditions">
            <p className="text-sm text-ink/60 -mt-1">
              Shown on the page where cards are bought, before anyone pays, and on every card.
              One line each.
            </p>
            <form action={saveGiftTermsAction} className="space-y-3">
              <TextArea label="" name="terms" rows={14} defaultValue={settings?.giftCardTerms || ""} />
              <button className="bg-navy text-white font-semibold rounded-md px-5 py-2.5 hover:bg-navy/90">
                Save the terms
              </button>
            </form>
          </Card>

          <Card title="How gift cards work here">
            <ul className="text-sm text-ink/75 space-y-2 list-disc pl-5">
              <li>A card is used in one go. No change is given and nothing is carried over.</li>
              <li>Guests hand them in at reception. A card cannot be applied to an online booking.</li>
              <li>Cards last two years from the day they are bought.</li>
              <li>
                Amounts offered on the website: {AMOUNTS.map((a) => `£${a / 100}`).join(", ")}, or
                any amount from {money(MIN)} to {money(MAX)}.
              </li>
              <li>
                A card only becomes usable once its payment has cleared, so a code cannot be taken
                from an abandoned checkout.
              </li>
            </ul>
            <p className="text-xs text-ink/50">
              These rules appear on the page where cards are bought, on the card itself, and in
              both emails, so a guest reads them before paying.
            </p>
          </Card>
        </>
      )}
    </>
  );
}
