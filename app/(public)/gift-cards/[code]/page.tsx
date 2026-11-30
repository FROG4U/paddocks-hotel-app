import Link from "next/link";
import { notFound } from "next/navigation";
import { getSettings } from "@/lib/data";
import { money } from "@/lib/booking";
import { cardState, findByCode, stateLabel } from "@/lib/gift-cards";
import QRCode from "qrcode";
import ShareCard from "./ShareCard";

export const dynamic = "force-dynamic";

// A gift is nobody else's business, so keep it out of search results.
export const metadata = { robots: { index: false, follow: false } };

export default async function GiftCardPage({
  params, searchParams,
}: {
  params: Promise<{ code: string }>;
  searchParams: Promise<{ bought?: string }>;
}) {
  const { code } = await params;
  const { bought } = await searchParams;
  let [card, s] = await Promise.all([findByCode(code), getSettings()]);
  if (!card) notFound();

  // Just paid but the webhook has not landed yet: ask Stripe and settle it,
  // so nobody is left looking at their own present marked unpaid.
  if (card.status === "pending") {
    const { settlePendingCard } = await import("@/lib/gift-card-flow");
    if (await settlePendingCard(card.id)) card = (await findByCode(code))!;
  }

  const state = cardState(card);
  const spent = card.initial - card.balance;
  // The code is money. It is not shown until the payment has cleared,
  // otherwise someone could start a checkout, abandon it and still walk in
  // with a code the hotel would honour.
  const paidFor = state !== "pending";

  const link = `${(s.siteUrl || "https://paddockshotel.com").replace(/\/$/, "")}/gift-cards/${card.code}`;
  // Scannable at reception, so nobody reads a code out letter by letter.
  const qr = paidFor
    ? await QRCode.toString(link, {
        type: "svg", margin: 0, width: 160, errorCorrectionLevel: "M",
        color: { dark: "#0a416c", light: "#ffffff" },
      }).catch(() => "")
    : "";

  return (
    <section className="bg-cream/50 min-h-[70vh]">
      <div className="mx-auto max-w-xl px-6 py-12">
        {bought && (
          <div className="mb-6 rounded-xl bg-green-600 text-white px-5 py-4">
            <p className="font-semibold">Thank you, that is paid for.</p>
            <p className="text-sm text-white/90 mt-1">
              {card.delivery === "now" && card.toEmail && !card.sendOn
                ? `We have emailed it to ${card.toName}. A copy is on its way to you too.`
                : card.sendOn
                  ? `We will email it to ${card.toName} on ${card.sendOn}. The link below is yours in the meantime.`
                  : "The link below is yours to pass on whenever you like."}
            </p>
          </div>
        )}

        {/* The card itself */}
        <div className="rounded-2xl overflow-hidden shadow-xl bg-navy text-white print:shadow-none">
          <div className="px-7 pt-8 pb-6 text-center border-b border-white/10">
            <p className="text-[11px] uppercase tracking-[0.2em] text-gold/80">{s.siteName}</p>
            <p className="font-display text-3xl mt-2">
              {card.occasion || "A gift for you"}
            </p>
            {card.toName && (
              <p className="text-white/70 mt-1">for {card.toName}</p>
            )}
          </div>

          <div className="px-7 py-8 text-center">
            <p className="text-[11px] uppercase tracking-[0.18em] text-white/50">
              {spent > 0 ? "Left on this card" : "Worth"}
            </p>
            <p className="font-display text-5xl text-gold mt-1">{money(card.balance)}</p>
            {spent > 0 && (
              <p className="text-xs text-white/50 mt-1">
                of {money(card.initial)} · {money(spent)} already spent
              </p>
            )}

            {card.message && (
              <p className="mt-6 text-white/85 italic leading-relaxed">&ldquo;{card.message}&rdquo;</p>
            )}
            <p className="mt-4 text-sm text-white/60">from {card.buyerName}</p>
          </div>

          <div className="px-7 pb-8">
            {paidFor ? (
              <div className="rounded-xl bg-white px-4 py-5 text-center">
                {qr && (
                  <div className="mx-auto w-[160px] h-[160px] mb-4" aria-hidden
                    dangerouslySetInnerHTML={{ __html: qr }} />
                )}
                <p className="text-[11px] uppercase tracking-[0.18em] text-navy/50">Your code</p>
                <p className="font-mono text-2xl tracking-[0.15em] mt-1 text-navy">{card.code}</p>
                <p className="text-[11px] text-ink/50 mt-2">
                  Show this at reception, or read the code out when you book.
                </p>
              </div>
            ) : (
              <div className="rounded-xl bg-white/10 px-4 py-5 text-center">
                <p className="text-sm text-white/80">
                  This gift card is waiting for payment to clear.
                </p>
                <p className="text-xs text-white/55 mt-2">
                  The code appears here as soon as it has gone through. If you have just paid,
                  refresh this page in a moment.
                </p>
              </div>
            )}
            <p className="text-center text-xs text-white/50 mt-3">
              {state === "active"
                ? card.expiresAt
                  ? `Valid until ${card.expiresAt.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}`
                  : "No expiry date"
                : stateLabel(state)}
            </p>
          </div>
        </div>

        {state === "active" && (
          <>
            <div className="mt-6 grid gap-3 sm:grid-cols-2 print:hidden">
              <Link href="/book"
                className="text-center bg-navy text-white font-semibold rounded-lg px-5 py-3 hover:bg-navy/90">
                Book a room
              </Link>
              <a href={`tel:${s.phone.replace(/\s/g, "")}`}
                className="text-center border border-navy/25 text-navy font-semibold rounded-lg px-5 py-3 hover:bg-navy/5">
                Call {s.phone}
              </a>
            </div>
            <ShareCard code={card.code} toName={card.toName} buyerName={card.buyerName}
              url={`${(s.siteUrl || "https://paddockshotel.com").replace(/\/$/, "")}/gift-cards/${card.code}`}
              hotel={s.siteName} />
          </>
        )}

        <p className="text-xs text-ink/50 mt-6 leading-relaxed">
          Spend it on a room, dinner in the restaurant, or an occasion with us. Hand it in at
          reception or read the code out when you book, and show the QR code above. The card is
          used in one go and no change is given, so use it against a bill of at least this much.
          Not exchangeable for cash.
        </p>
      </div>
    </section>
  );
}
