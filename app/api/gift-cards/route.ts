import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getStripe, stripeConfigured } from "@/lib/stripe";
import { AMOUNTS, MAX, MIN, EXPIRY_MONTHS, newGiftCode } from "@/lib/gift-cards";

export const dynamic = "force-dynamic";

function origin(req: NextRequest, siteUrl: string) {
  if (siteUrl) return siteUrl.replace(/\/$/, "");
  return req.nextUrl.origin;
}

export async function POST(req: NextRequest) {
  const s = await prisma.siteSettings.findUnique({ where: { id: 1 } });

  if (!stripeConfigured()) {
    return NextResponse.json({
      error: `Gift cards cannot be bought online yet. Please call us on ${s?.phone || "the hotel"} and we will sort one out for you.`,
    });
  }

  const body = await req.json().catch(() => ({}));
  const str = (v: unknown, n: number) => String(v ?? "").trim().slice(0, n);

  const amount = Math.round(Number(body.amount) || 0);
  const buyerName = str(body.buyerName, 120);
  const buyerEmail = str(body.buyerEmail, 200);
  const toName = str(body.toName, 120);
  const toEmail = str(body.toEmail, 200);
  const message = str(body.message, 500);
  const occasion = str(body.occasion, 40);
  const delivery = body.delivery === "self" ? "self" : "now";
  const sendOn = /^\d{4}-\d{2}-\d{2}$/.test(String(body.sendOn || "")) ? String(body.sendOn) : "";

  const email = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
  if (amount < MIN || amount > MAX) {
    return NextResponse.json({ error: `Please choose an amount between £${MIN / 100} and £${MAX / 100}.` });
  }
  if (!AMOUNTS.includes(amount) && amount % 500 !== 0) {
    return NextResponse.json({ error: "Please use a whole amount, in multiples of £5." });
  }
  if (!buyerName) return NextResponse.json({ error: "Please enter your name." });
  if (!email.test(buyerEmail)) return NextResponse.json({ error: "Please enter your email address, so we can send you the receipt." });
  if (delivery === "now") {
    if (!toName) return NextResponse.json({ error: "Please enter the name of the person it is for." });
    if (!email.test(toEmail)) return NextResponse.json({ error: "Please enter their email address, or choose to send it yourself." });
  }

  const card = await prisma.giftCard.create({
    data: {
      code: newGiftCode(),
      initial: amount,
      balance: amount,
      // Not spendable until Stripe says it has been paid for. Otherwise the
      // code could be read off the page and used without paying.
      status: "pending",
      buyerName, buyerEmail, toName, toEmail, message, occasion, delivery, sendOn,
      expiresAt: new Date(Date.now() + EXPIRY_MONTHS * 30.44 * 86400000),
    },
  });

  const base = origin(req, s?.siteUrl || "");
  const stripe = getStripe();
  const session = await stripe.checkout.sessions.create({
    mode: "payment",
    line_items: [{
      quantity: 1,
      price_data: {
        currency: "gbp",
        unit_amount: amount,
        product_data: {
          name: `${s?.siteName || "The Paddocks Hotel"} gift card`,
          description: toName ? `A gift for ${toName}` : "A gift towards a stay or a meal",
        },
      },
    }],
    customer_email: buyerEmail,
    metadata: { type: "gift_card", giftCardId: card.id },
    success_url: `${base}/gift-cards/${card.code}?bought=1`,
    cancel_url: `${base}/gift-cards`,
  });

  await prisma.giftCard.update({
    where: { id: card.id }, data: { stripeSessionId: session.id },
  });

  return NextResponse.json({ url: session.url });
}
