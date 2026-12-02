import { money } from "@/lib/booking";
import type { RoomPrice } from "@/lib/offers";

/**
 * A room's price with the discount made obvious: the old price struck
 * through, the new one beside it, and a red tag naming the offer.
 *
 * The struck-through figure is the room's ordinary nightly rate, not an
 * invented "was" price, so the saving on show is one the guest really makes.
 */
export default function OfferPrice({
  base, offer, size = "normal", suffix = "a night",
}: {
  base: number;
  offer?: RoomPrice | null;
  size?: "normal" | "large";
  suffix?: string;
}) {
  const big = size === "large" ? "text-2xl font-display" : "font-display text-lg";

  if (!offer) {
    return <span>From <span className={`${big} text-navy`}>{money(base)}</span> {suffix}</span>;
  }

  return (
    <span className="inline-flex flex-wrap items-baseline gap-x-2 gap-y-1">
      <span>From</span>
      <span className="text-ink/45 line-through">{money(offer.was)}</span>
      <span className={`${big} text-accent`}>{money(offer.price)}</span>
      <span>{suffix}</span>
      <span className="inline-block bg-accent text-white text-[10px] font-bold uppercase tracking-wide rounded-sm px-1.5 py-0.5 align-middle">
        {offer.rule}
      </span>
    </span>
  );
}
