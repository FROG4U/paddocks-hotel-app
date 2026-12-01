import "server-only";
import { prisma } from "./prisma";
import { getStripe, stripeConfigured } from "./stripe";

/**
 * Damage claims: charging a guest for something broken, missing or left in a
 * state after they have gone home.
 *
 * How it hangs together
 * ---------------------
 * When a guest books and agrees to it, their card is saved with Stripe and
 * this site keeps only Stripe's references to it (customer id, payment
 * method id, the brand and last four digits). No card number ever reaches
 * this server, so there is nothing here worth stealing.
 *
 * A claim is built a line at a time: what was damaged, what it costs, and a
 * photograph. Nothing is charged while it is a draft. The guest is emailed
 * the itemised breakdown first and given a few days to query it. Only then
 * is the card charged, either by hand or by the daily job.
 *
 * Why it works that way
 * ---------------------
 * A damage charge is the most disputed transaction in hospitality. If the
 * guest's bank asks Stripe to justify it, what wins is: the guest agreed to
 * the clause when they booked, they were sent an itemised breakdown with
 * photographs, and they were given time to object. Charging first and
 * explaining afterwards loses that argument and the fee on top.
 */

/** A card can only be charged later if all of this is on the booking. */
export function hasCardOnFile(b: {
  stripeCustomerId: string; stripePaymentMethodId: string;
}) {
  return !!b.stripeCustomerId && !!b.stripePaymentMethodId;
}

/** "Visa ending 4242", or a plain note when there is no card. */
export function cardLabel(b: { cardBrand: string; cardLast4: string }) {
  if (!b.cardLast4) return "";
  const brand = b.cardBrand
    ? b.cardBrand.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())
    : "Card";
  return `${brand} ending ${b.cardLast4}`;
}

/** Is the card past its expiry date? Charging an expired card will fail. */
export function cardExpired(b: { cardExpMonth: number; cardExpYear: number }) {
  if (!b.cardExpYear) return false;
  const now = new Date();
  const end = new Date(b.cardExpYear, b.cardExpMonth, 1); // first of the next month
  return end <= now;
}

export function newClaimReference() {
  const n = Math.random().toString(36).toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 5);
  return `PH-DMG-${n}`;
}

export const claimWithLines = {
  lines: { orderBy: { createdAt: "asc" } },
  booking: { include: { room: true } },
} as const;

export type ClaimFull = Awaited<ReturnType<typeof getClaim>>;

export function getClaim(id: string) {
  return prisma.damageClaim.findUnique({ where: { id }, include: claimWithLines });
}

/** The claim being built for a booking, created on first use. */
export async function ensureDraft(bookingId: string, adminName: string) {
  const open = await prisma.damageClaim.findFirst({
    where: { bookingId, status: "draft" },
    orderBy: { createdAt: "desc" },
  });
  if (open) return open;
  let reference = newClaimReference();
  for (let i = 0; i < 5; i++) {
    const clash = await prisma.damageClaim.findUnique({ where: { reference } });
    if (!clash) break;
    reference = newClaimReference();
  }
  return prisma.damageClaim.create({
    data: { bookingId, reference, raisedBy: adminName },
  });
}

/** Keep the stored total in step with the lines. Always call after a change. */
export async function retotal(claimId: string) {
  const lines = await prisma.damageLine.findMany({
    where: { claimId }, select: { amount: true },
  });
  const total = lines.reduce((n, l) => n + l.amount, 0);
  await prisma.damageClaim.update({ where: { id: claimId }, data: { total } });
  return total;
}

/** Claims that may still take money, newest first. */
export function openClaims(bookingId: string) {
  return prisma.damageClaim.findMany({
    where: { bookingId },
    include: { lines: { orderBy: { createdAt: "asc" } } },
    orderBy: { createdAt: "desc" },
  });
}

export function claimIsOpen(status: string) {
  return status === "draft" || status === "notified" || status === "queried"
    || status === "awaiting_payment";
}

/**
 * Take the money from the card the guest left on file.
 *
 * Returns what happened rather than throwing, because every outcome needs
 * telling to someone: the admin on screen, and the guest by email.
 */
export async function chargeClaim(claimId: string, chargedBy: string): Promise<
  | { ok: true; paymentId: string }
  | { ok: false; reason: "not_chargeable" | "no_card" | "no_stripe" | "declined"; message: string }
> {
  const claim = await getClaim(claimId);
  if (!claim) return { ok: false, reason: "not_chargeable", message: "That claim no longer exists." };
  if (claim.total <= 0) {
    return { ok: false, reason: "not_chargeable", message: "There is nothing to charge: add a line first." };
  }
  if (claim.status === "charged" || claim.status === "paid") {
    return { ok: false, reason: "not_chargeable", message: "That claim has already been paid." };
  }
  if (claim.status === "cancelled") {
    return { ok: false, reason: "not_chargeable", message: "That claim was cancelled." };
  }
  if (!stripeConfigured()) {
    return { ok: false, reason: "no_stripe", message: "Stripe is not set up, so no card can be charged." };
  }
  const b = claim.booking;
  if (!hasCardOnFile(b)) {
    return {
      ok: false, reason: "no_card",
      message: "There is no card on file for this booking, so it cannot be charged here. Email the guest a payment request instead.",
    };
  }

  try {
    const intent = await getStripe().paymentIntents.create({
      amount: claim.total,
      currency: "gbp",
      customer: b.stripeCustomerId,
      payment_method: b.stripePaymentMethodId,
      // No guest is sitting at a screen, so Stripe has to be told this is a
      // charge they agreed to in advance rather than one they are watching.
      off_session: true,
      confirm: true,
      description: `Damage claim ${claim.reference}, booking ${b.reference}`,
      metadata: {
        type: "damage_claim",
        claimId: claim.id,
        reference: claim.reference,
        bookingId: b.id,
        bookingReference: b.reference,
      },
    });

    if (intent.status !== "succeeded") {
      // "requires_action" and friends mean the bank wants the guest present.
      await prisma.damageClaim.update({
        where: { id: claimId },
        data: { lastError: `Stripe returned ${intent.status}` },
      });
      return {
        ok: false, reason: "declined",
        message: "The guest's bank wants them to approve this themselves, so it could not be taken automatically. Email them a payment request instead.",
      };
    }

    await prisma.damageClaim.update({
      where: { id: claimId },
      data: {
        status: "charged",
        chargedAt: new Date(),
        chargedBy,
        stripePaymentId: intent.id,
        lastError: "",
      },
    });
    return { ok: true, paymentId: intent.id };
  } catch (e) {
    const message = e instanceof Error ? e.message : "The card was refused.";
    await prisma.damageClaim.update({
      where: { id: claimId },
      data: { lastError: message.slice(0, 400) },
    });
    return {
      ok: false, reason: "declined",
      message: `The card was refused: ${message} Email the guest a payment request instead.`,
    };
  }
}

/**
 * A Stripe page the guest can pay on themselves, for when the card on file
 * is refused, has expired, or was never taken (a booking made by phone).
 */
export async function createPayLink(claimId: string): Promise<
  { ok: true; url: string } | { ok: false; message: string }
> {
  const claim = await getClaim(claimId);
  if (!claim) return { ok: false, message: "That claim no longer exists." };
  if (claim.total <= 0) return { ok: false, message: "There is nothing to pay: add a line first." };
  if (!stripeConfigured()) return { ok: false, message: "Stripe is not set up, so no payment can be taken." };

  const s = await prisma.siteSettings.findUnique({ where: { id: 1 } });
  const base = (s?.siteUrl || "https://paddockshotel.com").replace(/\/$/, "");

  try {
    const session = await getStripe().checkout.sessions.create({
      mode: "payment",
      customer_email: claim.booking.guestEmail || undefined,
      client_reference_id: claim.reference,
      line_items: [{
        quantity: 1,
        price_data: {
          currency: "gbp",
          unit_amount: claim.total,
          product_data: {
            name: `Damage claim ${claim.reference}`,
            description: `Booking ${claim.booking.reference}. ${claim.lines.length} item${claim.lines.length === 1 ? "" : "s"}.`,
          },
        },
      }],
      metadata: {
        type: "damage_claim",
        claimId: claim.id,
        reference: claim.reference,
        bookingId: claim.bookingId,
      },
      payment_intent_data: {
        description: `Damage claim ${claim.reference}, booking ${claim.booking.reference}`,
        metadata: { type: "damage_claim", claimId: claim.id, reference: claim.reference },
      },
      success_url: `${base}/damage/paid?ref=${encodeURIComponent(claim.reference)}`,
      cancel_url: `${base}/damage/paid?ref=${encodeURIComponent(claim.reference)}&cancelled=1`,
    });
    if (!session.url) return { ok: false, message: "Stripe did not return a payment page." };

    await prisma.damageClaim.update({
      where: { id: claimId },
      data: {
        status: "awaiting_payment",
        payLinkUrl: session.url,
        payLinkSessionId: session.id,
      },
    });
    return { ok: true, url: session.url };
  } catch (e) {
    return {
      ok: false,
      message: `Stripe would not make a payment page: ${e instanceof Error ? e.message : "unknown error"}`,
    };
  }
}

/** Called from the Stripe webhook when a guest pays through the link. */
export async function markClaimPaid(claimId: string, paymentId: string) {
  const claim = await prisma.damageClaim.findUnique({ where: { id: claimId } });
  if (!claim || claim.status === "paid" || claim.status === "charged") return null;
  const updated = await prisma.damageClaim.update({
    where: { id: claimId },
    data: { status: "paid", chargedAt: new Date(), stripePaymentId: paymentId, lastError: "" },
  });
  return updated;
}

/**
 * The daily job: charge claims whose notice period has run out.
 *
 * A claim the guest has queried is left alone on purpose. Nothing is taken
 * from someone who has said they disagree until a person has looked at it.
 */
export async function chargeDueClaims() {
  const due = await prisma.damageClaim.findMany({
    where: { status: "notified", dueAt: { lte: new Date() }, total: { gt: 0 } },
    select: { id: true },
  });

  const results: { id: string; charged: boolean; note: string }[] = [];
  for (const { id } of due) {
    const out = await chargeClaim(id, "The daily job");
    if (out.ok) {
      const { sendDamageCharged } = await import("./email");
      await sendDamageCharged(id).catch(() => {});
      results.push({ id, charged: true, note: "charged" });
      continue;
    }
    // Could not take it automatically: give the guest a link rather than
    // leaving the claim stuck with nobody told.
    const link = await createPayLink(id);
    if (link.ok) {
      const { sendDamagePayRequest } = await import("./email");
      await sendDamagePayRequest(id).catch(() => {});
      results.push({ id, charged: false, note: "payment link sent" });
    } else {
      results.push({ id, charged: false, note: out.message });
    }
  }
  return { due: due.length, results };
}
