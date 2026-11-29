import "server-only";
import { prisma } from "./prisma";
import { money } from "./booking";

/**
 * Gift cards for a stay.
 *
 * A card is money the hotel has already been paid, so the rules are
 * deliberately strict: nothing is spendable until Stripe confirms the
 * payment, every movement is written down, and a balance can never go below
 * zero or be spent twice at once.
 */

export const AMOUNTS = [5000, 10000, 15000, 25000, 50000]; // pence
export const MIN = 2500;
export const MAX = 100000;
export const EXPIRY_MONTHS = 24;

export const OCCASIONS = [
  "", "Birthday", "Anniversary", "Christmas", "Wedding", "Thank you", "Just because",
];

/** PH-GIFT-K3Q9AX. No 0/O or 1/I, so it can be read down the phone. */
export function newGiftCode() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let out = "";
  for (let i = 0; i < 6; i++) out += alphabet[Math.floor(Math.random() * alphabet.length)];
  return `PH-GIFT-${out}`;
}

export function normaliseCode(raw: string) {
  const bare = (raw || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (!bare) return "";
  const body = bare.replace(/^PHGIFT/, "");
  return `PH-GIFT-${body}`;
}

export type CardState = "pending" | "active" | "used" | "void" | "expired";

export function cardState(c: { status: string; balance: number; expiresAt: Date | null }): CardState {
  if (c.status === "void") return "void";
  if (c.status === "pending") return "pending";
  if (c.expiresAt && c.expiresAt < new Date()) return "expired";
  if (c.balance <= 0) return "used";
  return "active";
}

export function stateLabel(s: CardState) {
  return {
    pending: "Not paid for yet",
    active: "Ready to use",
    used: "All spent",
    void: "Cancelled",
    expired: "Expired",
  }[s];
}

/** Look one up by code, for the voucher page and the redeem screen. */
export async function findByCode(raw: string) {
  const code = normaliseCode(raw);
  if (!code) return null;
  return prisma.giftCard.findUnique({
    where: { code },
    include: { entries: { orderBy: { createdAt: "desc" } } },
  });
}

/**
 * Take money off a card.
 *
 * Done as one conditional update rather than read-then-write, so two people
 * spending the same card at the same moment cannot both succeed.
 */
export async function spend(
  code: string,
  amount: number,
  opts: { note?: string; bookingRef?: string; byAdmin?: string } = {}
): Promise<{ ok: true; left: number } | { ok: false; error: string }> {
  const card = await prisma.giftCard.findUnique({ where: { code: normaliseCode(code) } });
  if (!card) return { ok: false, error: "No gift card with that code." };

  const state = cardState(card);
  if (state !== "active") return { ok: false, error: `That card is ${stateLabel(state).toLowerCase()}.` };
  if (amount <= 0) return { ok: false, error: "Enter how much to take off the card." };
  if (amount > card.balance) {
    return { ok: false, error: `That card only has ${money(card.balance)} left on it.` };
  }

  const done = await prisma.giftCard.updateMany({
    where: { id: card.id, status: "active", balance: { gte: amount } },
    data: { balance: { decrement: amount } },
  });
  if (done.count === 0) return { ok: false, error: "That card was just used elsewhere. Check the balance." };

  await prisma.giftCardEntry.create({
    data: {
      giftCardId: card.id,
      amount: -amount,
      note: opts.note || "Spent at the hotel",
      bookingRef: opts.bookingRef || "",
      byAdmin: opts.byAdmin || "",
    },
  });

  const left = card.balance - amount;
  if (left <= 0) {
    await prisma.giftCard.update({ where: { id: card.id }, data: { status: "used" } });
  }
  return { ok: true, left };
}

/** Put money back, for a cancelled stay or a mistake at the desk. */
export async function refund(code: string, amount: number, note: string, byAdmin: string) {
  const card = await prisma.giftCard.findUnique({ where: { code: normaliseCode(code) } });
  if (!card) return { ok: false as const, error: "No gift card with that code." };
  if (amount <= 0) return { ok: false as const, error: "Enter an amount." };
  if (card.balance + amount > card.initial) {
    return { ok: false as const, error: `That would put the card above the ${money(card.initial)} it was bought for.` };
  }

  await prisma.giftCard.update({
    where: { id: card.id },
    data: {
      balance: { increment: amount },
      status: card.status === "used" ? "active" : card.status,
    },
  });
  await prisma.giftCardEntry.create({
    data: { giftCardId: card.id, amount, note: note || "Put back", byAdmin },
  });
  return { ok: true as const };
}

/**
 * Hand a gift card's money back when a stay does not go ahead.
 *
 * Safe to call more than once: an expiring hold, a cancellation and the
 * Stripe webhook can all fire for the same booking, and the guest should get
 * their money back once, not three times. The already-done check is the
 * refund entry itself, so it needs no extra column to keep in step.
 */
export async function releaseGiftCredit(bookingId: string, why: string) {
  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    select: { reference: true, giftCardCode: true, giftCredit: true },
  });
  if (!booking?.giftCardCode || booking.giftCredit <= 0) return false;

  const card = await prisma.giftCard.findUnique({
    where: { code: booking.giftCardCode }, select: { id: true },
  });
  if (!card) return false;

  const alreadyBack = await prisma.giftCardEntry.findFirst({
    where: { giftCardId: card.id, bookingRef: booking.reference, amount: { gt: 0 } },
  });
  if (alreadyBack) return false;

  await prisma.giftCard.update({
    where: { id: card.id },
    data: { balance: { increment: booking.giftCredit }, status: "active" },
  });
  await prisma.giftCardEntry.create({
    data: {
      giftCardId: card.id,
      amount: booking.giftCredit,
      note: why,
      bookingRef: booking.reference,
    },
  });
  return true;
}
