import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { cardState, normaliseCode } from "@/lib/gift-cards";
import { sendGiftToRecipient } from "@/lib/gift-card-flow";

export const dynamic = "force-dynamic";

// Holding the code is holding the gift, so whoever has it may pass it on.
// Capped so the address cannot be used to send a pile of mail.
const sent = new Map<string, number[]>();
function tooMany(code: string) {
  const now = Date.now();
  const hits = (sent.get(code) || []).filter((t) => t > now - 3600_000);
  hits.push(now);
  sent.set(code, hits);
  if (sent.size > 2000) sent.clear();
  return hits.length > 5;
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const body = await req.json().catch(() => ({}));
  const toEmail = String(body.toEmail || "").trim().slice(0, 200);
  const toName = String(body.toName || "").trim().slice(0, 120);

  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(toEmail)) {
    return NextResponse.json({ error: "Please enter a valid email address." }, { status: 400 });
  }

  const card = await prisma.giftCard.findUnique({ where: { code: normaliseCode(code) } });
  if (!card) return NextResponse.json({ error: "That gift card was not found." }, { status: 404 });

  const state = cardState(card);
  if (state !== "active") {
    return NextResponse.json({ error: `That card is ${state === "pending" ? "not paid for yet" : state}.` }, { status: 400 });
  }
  if (tooMany(card.code)) {
    return NextResponse.json({ error: "That card has been sent on a few times already. Try again later." }, { status: 429 });
  }

  // Point the card at its new owner and let it go out again.
  await prisma.giftCard.update({
    where: { id: card.id },
    data: { toEmail, toName: toName || card.toName, sentAt: null, delivery: "now" },
  });

  const ok = await sendGiftToRecipient(card.id).catch(() => false);
  if (!ok) {
    // Put it back as it was, so a card is never left addressed to someone
    // who did not actually receive it.
    await prisma.giftCard.update({
      where: { id: card.id },
      data: { toEmail: card.toEmail, toName: card.toName, sentAt: card.sentAt, delivery: card.delivery },
    }).catch(() => {});
    return NextResponse.json({ error: "We could not send it just now. Please try again shortly." }, { status: 502 });
  }
  return NextResponse.json({ ok: true, toEmail });
}
