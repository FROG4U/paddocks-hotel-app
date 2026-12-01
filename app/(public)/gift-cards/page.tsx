import type { Metadata } from "next";
import { getSettings } from "@/lib/data";
import { stripeConfigured } from "@/lib/stripe";
import { AMOUNTS, OCCASIONS } from "@/lib/gift-cards";
import BuyForm from "./BuyForm";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  // The layout appends the hotel's name, so this is just the page's own part.
  return {
    title: "Gift Cards",
    description:
      "Give a night in the Wye Valley. Gift cards for The Paddocks Hotel in Symonds Yat West, sent by email with your own message, and valid for two years towards a room, a meal or an occasion.",
    keywords: "hotel gift card Ross-on-Wye, hotel voucher Wye Valley, gift voucher Symonds Yat, hotel gift voucher Herefordshire",
  };
}

export default async function GiftCardsPage() {
  const s = await getSettings();

  return (
    <>
      <section className="bg-navy text-white">
        <div className="mx-auto max-w-3xl px-6 py-16 text-center">
          <h1 className="font-display text-4xl sm:text-5xl">Gift Cards</h1>
          <p className="mt-4 text-white/75 text-lg leading-relaxed">
            Give someone a night in the Wye Valley, dinner in the restaurant, or simply let them
            choose. Sent by email with your own message, the moment you buy it or on the morning
            of the day itself.
          </p>
        </div>
      </section>

      <section className="bg-white">
        <div className="mx-auto max-w-3xl px-6 py-12">
          <BuyForm
            amounts={AMOUNTS}
            occasions={OCCASIONS}
            canBuy={stripeConfigured()}
            phone={s.phone}
          />
        </div>
      </section>

      <section className="bg-cream/40 border-t border-black/5">
        <div className="mx-auto max-w-3xl px-6 py-12">
          <h2 className="font-display text-2xl text-navy mb-5">How it works</h2>
          <ol className="space-y-4 text-ink/75">
            <li className="flex gap-3">
              <span className="font-display text-xl text-gold">1</span>
              <span>Choose an amount and write your message.</span>
            </li>
            <li className="flex gap-3">
              <span className="font-display text-xl text-gold">2</span>
              <span>
                Pay by card. We email the gift card straight to them, or to you if you would rather
                hand it over yourself.
              </span>
            </li>
            <li className="flex gap-3">
              <span className="font-display text-xl text-gold">3</span>
              <span>
                They spend it on a room, a meal or an event. A card is used in one go, so it is
                worth choosing an amount that suits what they are likely to spend.
              </span>
            </li>
          </ol>
          <div className="mt-8 rounded-xl border border-black/10 bg-white p-5">
            <p className="text-sm font-semibold text-navy mb-1">Please read before you buy</p>
            <p className="text-sm text-ink/70 mb-3">
              A gift card is <strong>used in one go</strong>. No change is given, so if the bill
              comes to less than the card, the difference is not refunded or carried over.
            </p>
            <details>
              <summary className="cursor-pointer text-sm text-navy hover:underline">
                All the terms and conditions
              </summary>
              <ul className="mt-3 space-y-1.5 text-xs text-ink/60 leading-relaxed list-disc pl-5">
                {s.giftCardTerms.split("\n").map((t) => t.trim()).filter(Boolean).map((t) => (
                  <li key={t}>{t}</li>
                ))}
              </ul>
            </details>
            <p className="text-xs text-ink/50 mt-3">
              To buy one over the phone, call{" "}
              <a href={`tel:${s.phone.replace(/\s/g, "")}`} className="underline">{s.phone}</a>.
            </p>
          </div>
        </div>
      </section>
    </>
  );
}
