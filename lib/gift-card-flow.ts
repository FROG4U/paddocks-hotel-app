import "server-only";
import { prisma } from "./prisma";
import { money } from "./booking";
import { sendEmail } from "./email";
import { notifyAdmins } from "./push";

/**
 * What happens once a gift card has actually been paid for.
 *
 * Safe to run twice: Stripe will happily send the same webhook again, and a
 * guest should not get two copies of their present.
 */
export async function activateGiftCard(id: string) {
  const card = await prisma.giftCard.findUnique({ where: { id } });
  if (!card || card.status !== "pending") return;

  await prisma.giftCard.update({ where: { id }, data: { status: "active" } });
  await prisma.giftCardEntry.create({
    data: { giftCardId: id, amount: card.initial, note: "Bought on the website" },
  });

  const s = await prisma.siteSettings.findUnique({ where: { id: 1 } });
  const base = (s?.siteUrl || "https://paddockshotel.com").replace(/\/$/, "");
  const link = `${base}/gift-cards/${card.code}`;
  const hotel = s?.siteName || "The Paddocks Hotel";

  // The buyer always gets their receipt and the link, whoever it is for.
  await sendEmail({
    to: card.buyerEmail,
    subject: `Your ${hotel} gift card`,
    heading: "Thank you, your gift card is ready",
    body: [
      `You have bought a <strong>${money(card.initial)}</strong> gift card for ${hotel}.`,
      card.toName
        ? card.delivery === "now"
          ? `We have sent it to ${card.toName} at ${card.toEmail}.`
          : `It is yours to pass on to ${card.toName} whenever you like, using the link below.`
        : "Use the link below whenever you would like to pass it on.",
      `The code is <strong>${card.code}</strong>. It can be used towards a room, a meal or an event, is used in one go with no change given, and is valid for a year.`,
    ],
    button: { label: "Open the gift card", url: link },
  }).catch(() => {});

  // And the recipient gets the present itself, if they are to have it now.
  if (card.delivery === "now" && card.toEmail && !card.sendOn) {
    await sendGiftToRecipient(card.id).catch(() => {});
  }

  await notifyAdmins("giftCards", {
    title: `Gift card sold - ${money(card.initial)}`,
    body: `${card.buyerName}${card.toName ? ` for ${card.toName}` : ""}`,
    url: "/admin/gift-cards",
    tag: `gift-${card.id}`,
  }).catch(() => {});
}

/** The email the lucky person actually receives. */
export async function sendGiftToRecipient(id: string) {
  const card = await prisma.giftCard.findUnique({ where: { id } });
  if (!card || card.status !== "active" || !card.toEmail || card.sentAt) return;

  const s = await prisma.siteSettings.findUnique({ where: { id: 1 } });
  const base = (s?.siteUrl || "https://paddockshotel.com").replace(/\/$/, "");
  const hotel = s?.siteName || "The Paddocks Hotel";

  const ok = await sendEmail({
    to: card.toEmail,
    subject: card.occasion
      ? `${card.occasion} - a gift from ${card.buyerName}`
      : `${card.buyerName} has sent you a gift`,
    heading: card.occasion || `A gift from ${card.buyerName}`,
    body: [
      `${card.buyerName} has bought you a <strong>${money(card.initial)}</strong> gift card for ${hotel}, in the Wye Valley.`,
      card.message ? `<em>"${card.message}"</em>` : "",
      `Spend it on a room, dinner in the restaurant, or an occasion of your own. Your code is <strong>${card.code}</strong>.`,
      `It is used in one go and no change is given, so save it for a bill of at least ${money(card.initial)}.`,
      `Book at ${base}, or call ${s?.phone || ""} and read the code out. It is valid for a year from the day it was bought.`,
    ].filter(Boolean),
    button: { label: "See your gift card", url: `${base}/gift-cards/${card.code}` },
  });

  if (ok) await prisma.giftCard.update({ where: { id }, data: { sentAt: new Date() } });
  return ok;
}

/**
 * Cards bought for a date in the future. Called from the same place the
 * review emails are nudged along, so it needs no cron of its own.
 */
export async function sendDueGiftCards() {
  const today = new Date().toISOString().slice(0, 10);
  const due = await prisma.giftCard.findMany({
    where: { status: "active", sentAt: null, delivery: "now", sendOn: { lte: today, not: "" } },
    select: { id: true },
    take: 20,
  });
  for (const c of due) await sendGiftToRecipient(c.id).catch(() => {});
}

/**
 * A safety net for the moment after paying.
 *
 * The webhook normally activates the card, but it can arrive late or be
 * missed, and a buyer who has just paid should never be looking at a card
 * that says it has not been paid for. So when someone opens a pending card
 * we ask Stripe directly whether that checkout was paid, and if it was, we
 * activate it here. Activation itself only ever runs once.
 */
export async function settlePendingCard(id: string) {
  const card = await prisma.giftCard.findUnique({ where: { id } });
  if (!card || card.status !== "pending" || !card.stripeSessionId) return false;

  const { getStripe, stripeConfigured } = await import("./stripe");
  if (!stripeConfigured()) return false;

  try {
    const session = await getStripe().checkout.sessions.retrieve(card.stripeSessionId);
    if (session.payment_status !== "paid") return false;
  } catch {
    return false;
  }

  await activateGiftCard(id);
  return true;
}
