import Link from "next/link";
import { notFound } from "next/navigation";
import { getSettings } from "@/lib/data";
import { money } from "@/lib/booking";
import { cardState, findByCode, stateLabel } from "@/lib/gift-cards";
import Image from "next/image";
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
        <div className="rounded-2xl bg-[#faf6ee] p-2 shadow-xl print:shadow-none">
          <div className="border-[1.5px] border-gold rounded-xl px-7 py-9 text-center">
            <Image src="/icon-192.png" alt="" width={44} height={44}
              className="mx-auto mb-3 rounded-lg" />
            <p className="text-[11px] uppercase tracking-[0.2em] text-navy/70">{s.siteName}</p>

            <p className="font-display text-3xl text-navy mt-3">
              {card.occasion || "A gift for you"}
            </p>
            {card.toName && <p className="text-ink/60 mt-1">for {card.toName}</p>}

            <p className="text-[11px] uppercase tracking-[0.18em] text-navy/50 mt-7">
              {spent > 0 ? "Left on this card" : "Worth"}
            </p>
            <p className="font-display text-5xl text-navy leading-none mt-1">{money(card.balance)}</p>
            {spent > 0 && (
              <p className="text-xs text-ink/45 mt-1">
                of {money(card.initial)} · {money(spent)} already spent
              </p>
            )}

            {/* Not the display face: it is small caps, and a message from one
                person to another should not read as though it is shouted. */}
            {card.message && (
              <p className="italic text-[17px] text-ink/75 leading-relaxed mt-6 px-2">
                &ldquo;{card.message}&rdquo;
              </p>
            )}
            <p className="text-sm text-ink/55 mt-3">from {card.buyerName}</p>

            <div className="mt-7 pt-6 border-t border-dashed border-gold/60">
              {paidFor ? (
                <>
                  {qr && (
                    <div className="mx-auto w-[150px] h-[150px] mb-4" aria-hidden
                      dangerouslySetInnerHTML={{ __html: qr }} />
                  )}
                  <p className="font-mono text-xl tracking-[0.15em] text-navy">{card.code}</p>
                  <p className="text-[11px] text-ink/55 mt-2 leading-relaxed">
                    Show this at reception, or read the code out when you book.<br />
                    Used in one go, no change given.
                    {card.expiresAt && (
                      <> Valid until {card.expiresAt.toLocaleDateString("en-GB", {
                        day: "numeric", month: "long", year: "numeric" })}.</>
                    )}
                  </p>
                </>
              ) : (
                <>
                  <p className="text-sm text-ink/70">This gift card is waiting for payment to clear.</p>
                  <p className="text-xs text-ink/50 mt-2">
                    The code appears here as soon as it has gone through. If you have just paid,
                    refresh this page in a moment.
                  </p>
                </>
              )}
              {state !== "active" && state !== "pending" && (
                <p className="text-xs font-semibold text-red-700 mt-3">{stateLabel(state)}</p>
              )}
            </div>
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

        <details className="mt-7 print:open">
          <summary className="cursor-pointer text-sm font-medium text-navy hover:underline">
            Terms and conditions
          </summary>
          <ul className="mt-3 space-y-1.5 text-xs text-ink/55 leading-relaxed list-disc pl-5">
            {s.giftCardTerms.split("\n").map((t) => t.trim()).filter(Boolean).map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
        </details>
      </div>
    </section>
  );
}
