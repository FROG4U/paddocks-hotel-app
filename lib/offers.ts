import { prisma } from "@/lib/prisma";
import { addDays, formatDate, money, priceNight, todayUK, type Rule } from "@/lib/booking";

/**
 * What guests are told about a discount.
 *
 * There is one rule about everything in here: the price a guest is shown must
 * be worked out by the same code that takes their money. So nothing below
 * calculates a discount of its own. It asks priceNight, exactly as the quote
 * does, and reports what comes back. If the two ever drifted apart we would be
 * advertising a price the booking form then refuses, which is worse than
 * showing no price at all.
 */

/** Discounts the hotel ticked "show on site", still running. */
export function liveOffers() {
  return prisma.priceRule.findMany({
    where: { active: true, showOnSite: true, end: { gte: todayUK() } },
    orderBy: { start: "asc" },
  });
}

/**
 * Every live discount, shown or hidden. Needed for prices: a quiet discount
 * the hotel chose not to advertise still lowers what the guest pays, and a
 * struck-through price that ignored it would be wrong.
 */
export function pricingRules() {
  return prisma.priceRule.findMany({ where: { active: true } });
}

/** "20% off", "£15 a night off", "£95 a night". */
export function offerSaving(r: { kind: string; value: number }) {
  if (r.kind === "percent") return `${r.value}% off`;
  if (r.kind === "amount") return `${money(r.value)} a night off`;
  return `${money(r.value)} a night`;
}

const DAYS = ["Sundays", "Mondays", "Tuesdays", "Wednesdays", "Thursdays", "Fridays", "Saturdays"];
const short = { day: "numeric", month: "long" } as const;

/** "1 to 30 December", shortened when both dates share a month. */
export function offerWhen(r: { start: string; end: string }) {
  const a = formatDate(r.start, short);
  const b = formatDate(r.end, short);
  if (a === b) return a;
  const month = a.split(" ").slice(1).join(" ");
  return b.endsWith(month) ? `${a.split(" ")[0]} to ${b}` : `${a} to ${b}`;
}

/**
 * Whether the offer's own name already states the saving, as "FestiveDeal
 * 20% OFF" does. Hotels tend to put it there, and repeating it in the badge
 * and again in the sentence reads like a stutter.
 */
export function nameSaysSaving(r: { name: string; kind: string; value: number }) {
  const token = r.kind === "percent" ? `${r.value}%` : money(r.value);
  return r.name.toLowerCase().includes(token.toLowerCase());
}

/** The full sentence a guest reads, built from the rule itself. */
export function offerLine(r: {
  name: string; kind: string; value: number; start: string; end: string; weekdays: string; minNights: number;
}) {
  const bits = [nameSaysSaving(r)
    ? `on nights from ${offerWhen(r)}`
    : `${offerSaving(r)} on nights from ${offerWhen(r)}`];
  if (r.weekdays) bits.push(r.weekdays.split(",").map((d) => DAYS[+d]).join(" and ") + " only");
  if (r.minNights > 1) bits.push(`stays of ${r.minNights} nights or more`);
  return bits.join(", ");
}

export type RoomPrice = {
  /** What a guest would actually pay, lowest night in the window. */
  price: number;
  /** The room's ordinary price, only set when it is higher than `price`. */
  was: number;
  /** The discount's name, for the little tag. */
  rule: string;
};

/**
 * The cheapest one night this room can be had for between two dates.
 *
 * Scanned a night at a time rather than reasoned about, because discounts can
 * overlap, land on chosen weekdays, or replace the rate outright. Walking the
 * dates is the only way to be certain the advertised price is a price the
 * guest can really get. Stays are costed as a single night, so an offer that
 * needs three nights never inflates the saving on show.
 *
 * Two separate lists go in on purpose. `rules` is every live rule, so the
 * price is worked out against reality, a Christmas surcharge included. `shown`
 * is only the rules the hotel ticked to advertise. A night counts as a deal
 * worth printing on the website solely when the saving comes from an
 * advertised offer, so a quiet discount stays quiet, and a night whose rate
 * went up is simply never the cheapest and drops out by itself.
 */
export function bestNightly(
  room: { bookable: boolean; basePrice: number; id: string },
  rules: Rule[],
  shown: Set<string>,
  from: string,
  to: string,
): RoomPrice | null {
  if (!room.bookable || room.basePrice <= 0) return null;
  const mine = rules.filter((r) => !r.roomId || r.roomId === room.id);
  if (!mine.length) return null;

  let best: RoomPrice | null = null;
  // A year is further ahead than anyone books, and stops a mistyped end date
  // turning a page render into a long loop.
  for (let date = from, i = 0; date <= to && i < 365; date = addDays(date, 1), i++) {
    const night = priceNight(room.basePrice, date, mine, 1);
    if (night.price >= room.basePrice) continue;
    if (!night.rule || !shown.has(night.rule)) continue;
    if (!best || night.price < best.price) best = { price: night.price, was: room.basePrice, rule: night.rule };
  }
  return best;
}

/** The same, for a list of rooms, keyed by room id. */
export function bestNightlyByRoom(
  rooms: { bookable: boolean; basePrice: number; id: string }[],
  rules: Rule[],
  shown: Set<string>,
  from: string,
  to: string,
) {
  const out = new Map<string, RoomPrice>();
  for (const room of rooms) {
    const p = bestNightly(room, rules, shown, from, to);
    if (p) out.set(room.id, p);
  }
  return out;
}

/**
 * Everything a public page needs to show offers: the offers themselves and,
 * per room, the lowest advertised nightly price. One call so that the ribbon,
 * the room pages and the booking page can never disagree with one another.
 */
export async function offerPrices(rooms: { bookable: boolean; basePrice: number; id: string }[]) {
  const offers = await liveOffers();
  if (!offers.length) return { offers, prices: new Map<string, RoomPrice>() };

  const today = todayUK();
  const rules = await pricingRules();
  const shown = new Set(offers.map((o) => o.name));
  const from = offers.reduce((a, o) => (o.start < a ? o.start : a), offers[0].start);
  const to = offers.reduce((a, o) => (o.end > a ? o.end : a), offers[0].end);

  return {
    offers,
    prices: bestNightlyByRoom(rooms, rules, shown, from > today ? from : today, to),
  };
}
