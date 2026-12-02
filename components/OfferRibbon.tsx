import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { money } from "@/lib/booking";
import { nameSaysSaving, offerLine, offerPrices, offerSaving } from "@/lib/offers";

/**
 * The red band that tells guests there is money off.
 *
 * It reads the discount the hotel set under Rates & Offers and says what it
 * is worth in pounds, because "20% off" means nothing to someone who has not
 * yet seen a price. If no discount is running, or none is ticked to show,
 * nothing renders at all, so the band cannot be left up by accident once
 * Christmas is over: the end date takes it down on its own.
 */
export default async function OfferRibbon() {
  const rooms = await prisma.room.findMany({
    where: { bookable: true, basePrice: { gt: 0 }, units: { some: { active: true } } },
  });
  const { offers, prices } = await offerPrices(rooms);
  if (!offers.length) return null;

  // The headline offer is whichever is running or starts soonest.
  const offer = offers[0];

  // The cheapest room anyone could actually book during the offer.
  //
  // It is only printed when it beats the cheapest ordinary room rate. Without
  // that test a surcharge sitting over the same nights, a Christmas rate for
  // instance, can leave a room discounted to a figure that is still dearer
  // than the hotel's normal cheapest room, and the band would then shout a
  // "from" price higher than the everyday one. True arithmetic, false
  // impression. When it does not beat it, the offer is still advertised, just
  // without a price attached to it.
  let lowest = 0;
  for (const p of prices.values()) if (!lowest || p.price < lowest) lowest = p.price;
  const cheapestNormal = rooms.reduce((a, r) => (a === 0 || r.basePrice < a ? r.basePrice : a), 0);
  if (lowest >= cheapestNormal) lowest = 0;

  // Only badge the saving when the offer's name does not already shout it.
  const headline = offer.badge || (nameSaysSaving(offer) ? "" : offerSaving(offer));

  return (
    <aside className="bg-accent text-white">
      <div className="mx-auto max-w-[1240px] px-5 py-3.5 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-center">
        {headline && (
          <span className="inline-block bg-white text-accent font-bold uppercase tracking-wide text-[11px] rounded-sm px-2.5 py-1">
            {headline}
          </span>
        )}
        <p className="text-sm sm:text-[15px] leading-snug">
          <span className="font-semibold">{offer.name}</span>
          <span className="opacity-90">
            {" · "}
            {offer.description || offerLine(offer)}
            {lowest > 0 && <> {" · "}rooms from <span className="font-semibold">{money(lowest)}</span> a night</>}
          </span>
        </p>
        <Link
          href="/book"
          className="text-sm font-semibold underline underline-offset-4 decoration-white/60 hover:decoration-white whitespace-nowrap"
        >
          Book direct
        </Link>
      </div>
    </aside>
  );
}
