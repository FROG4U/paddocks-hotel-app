import type Stripe from "stripe";
import { prisma } from "@/lib/prisma";
import { confirmFromSession, getStripe, stripeConfigured } from "@/lib/stripe";
import { notifyHotel, sendBookingReceived } from "@/lib/email";
import { pushNewBooking } from "@/lib/push";

export const dynamic = "force-dynamic";

/**
 * Stripe tells us here when a payment completes, so a booking is confirmed
 * even if the guest closes the tab before reaching the confirmation page.
 * Set it up in Stripe: Developers, Webhooks, add endpoint
 *   https://paddockshotel.com/api/stripe/webhook
 * with the events checkout.session.completed and checkout.session.expired,
 * then put the signing secret in Plesk as STRIPE_WEBHOOK_SECRET.
 */
export async function POST(req: Request) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!stripeConfigured() || !secret) {
    return new Response("Stripe webhook not configured", { status: 503 });
  }

  const sig = req.headers.get("stripe-signature");
  if (!sig) return new Response("Missing signature", { status: 400 });

  const body = await req.text(); // the raw body is needed to check the signature
  let event: Stripe.Event;
  try {
    event = getStripe().webhooks.constructEvent(body, sig, secret);
  } catch {
    return new Response("Invalid signature", { status: 400 });
  }

  if (event.type === "checkout.session.completed" || event.type === "checkout.session.async_payment_succeeded") {
    const session = event.data.object as Stripe.Checkout.Session;

    // A gift card, not a stay. Paid for, so now it can be spent and sent.
    if (session.metadata?.type === "gift_card" && session.metadata.giftCardId) {
      const { activateGiftCard } = await import("@/lib/gift-card-flow");
      await activateGiftCard(session.metadata.giftCardId).catch(() => {});
      return new Response("ok");
    }

    // A damage claim the guest has paid through the link we emailed them.
    if (session.metadata?.type === "damage_claim" && session.metadata.claimId) {
      const { markClaimPaid } = await import("@/lib/damage");
      const { notifyHotelDamage } = await import("@/lib/email");
      const paymentId = typeof session.payment_intent === "string"
        ? session.payment_intent
        : session.payment_intent?.id ?? "";
      const paid = await markClaimPaid(session.metadata.claimId, paymentId).catch(() => null);
      if (paid) await notifyHotelDamage(paid.id, "paid").catch(() => {});
      return new Response("ok");
    }

    const booking = await confirmFromSession(session.id);
    // Only on the first settle, so a repeated webhook does not email twice.
    if (booking && !booking.guestEmailsSent.includes("received")) {
      await sendBookingReceived(booking.id);
      await notifyHotel(booking.id);
      await pushNewBooking(booking.id).catch(() => {});
    }
  }

  if (event.type === "checkout.session.expired") {
    const session = event.data.object as Stripe.Checkout.Session;
    const bookingId = session.metadata?.bookingId;
    if (bookingId) {
      const { releaseGiftCredit } = await import("@/lib/gift-cards");
      await releaseGiftCredit(bookingId, "Put back, the payment was not finished").catch(() => {});
      await prisma.booking.updateMany({
        where: { id: bookingId, status: "pending" },
        data: { status: "expired", expiresAt: null },
      });
    }
  }

  return new Response("ok");
}
