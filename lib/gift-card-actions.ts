"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { prisma } from "./prisma";
import { currentAdmin } from "./auth";
import { can } from "./perms";
import { money } from "./booking";
import {
  EXPIRY_MONTHS, MAX, MIN, newGiftCode, normaliseCode, undoUse, useUpCard,
} from "./gift-cards";
import { sendGiftToRecipient } from "./gift-card-flow";

async function gate() {
  const me = await currentAdmin();
  if (!me) redirect("/admin/login");
  if (!can(me, "giftCards")) redirect("/admin?denied=giftCards");
  return me;
}

const str = (fd: FormData, k: string) => (fd.get(k) ?? "").toString().trim();
const pence = (fd: FormData, k: string) => {
  const n = parseFloat(str(fd, k).replace(/[£,\s]/g, ""));
  return Number.isFinite(n) ? Math.round(n * 100) : 0;
};

function back(msg: string, kind: "ok" | "error" = "ok") {
  redirect(`/admin/gift-cards?${kind}=${encodeURIComponent(msg)}`);
}

/**
 * Sold over the phone or at the desk.
 *
 * Goes straight to active, because the money has already been taken by the
 * hotel rather than by Stripe. The person issuing it is recorded.
 */
export async function issueGiftCardAction(fd: FormData) {
  const me = await gate();
  const amount = pence(fd, "amount");
  const buyerName = str(fd, "buyerName");
  const toName = str(fd, "toName");
  const toEmail = str(fd, "toEmail");
  const message = str(fd, "message");

  if (amount < MIN || amount > MAX) {
    back(`Please enter an amount between ${money(MIN)} and ${money(MAX)}.`, "error");
  }
  if (!buyerName) back("Please say who bought it.", "error");

  const card = await prisma.giftCard.create({
    data: {
      code: newGiftCode(),
      initial: amount, balance: amount, status: "active",
      buyerName, buyerEmail: str(fd, "buyerEmail"),
      toName, toEmail, message,
      occasion: str(fd, "occasion"),
      delivery: toEmail ? "now" : "self",
      expiresAt: new Date(Date.now() + EXPIRY_MONTHS * 30.44 * 86400000),
    },
  });
  await prisma.giftCardEntry.create({
    data: { giftCardId: card.id, amount, note: "Sold by the hotel", byAdmin: me.name || me.email },
  });

  if (toEmail) await sendGiftToRecipient(card.id).catch(() => {});

  revalidatePath("/admin/gift-cards");
  back(`${money(amount)} gift card created: ${card.code}.`);
}

/**
 * A guest is using their card. One card, one go: the whole value goes, and
 * no change is given, so there is no amount to enter.
 */
export async function redeemGiftCardAction(fd: FormData) {
  const me = await gate();
  const code = normaliseCode(str(fd, "code"));

  const res = await useUpCard(code, {
    note: str(fd, "note") || "Used at the hotel",
    bookingRef: str(fd, "bookingRef"),
    byAdmin: me.name || me.email,
  });
  revalidatePath("/admin/gift-cards");
  if (!res.ok) back(res.error, "error");
  back(`${code} used. ${money((res as { spent: number }).spent)} off the bill. The card is now spent.`);
}

/** Put a card back after it was marked used by mistake. Not a refund. */
export async function refundGiftCardAction(fd: FormData) {
  const me = await gate();
  const code = normaliseCode(str(fd, "code"));
  const res = await undoUse(code, str(fd, "note"), me.name || me.email);
  revalidatePath("/admin/gift-cards");
  if (!res.ok) back(res.error, "error");
  back(`${code} is back to its full value and can be used again.`);
}

/** Stop a card being used, for a lost code or a disputed payment. */
export async function voidGiftCardAction(fd: FormData) {
  const me = await gate();
  const id = str(fd, "id");
  const card = await prisma.giftCard.findUnique({ where: { id } });
  if (!card) back("That card was not found.", "error");

  const nowVoid = card!.status !== "void";
  await prisma.giftCard.update({
    where: { id }, data: { status: nowVoid ? "void" : (card!.balance > 0 ? "active" : "used") },
  });
  await prisma.giftCardEntry.create({
    data: {
      giftCardId: id, amount: 0,
      note: nowVoid ? "Cancelled" : "Put back into use",
      byAdmin: me.name || me.email,
    },
  });
  revalidatePath("/admin/gift-cards");
  back(nowVoid ? `${card!.code} cancelled.` : `${card!.code} is usable again.`);
}

/** Send, or resend, the card to whoever it is for. */
export async function resendGiftCardAction(fd: FormData) {
  await gate();
  const id = str(fd, "id");
  await prisma.giftCard.update({ where: { id }, data: { sentAt: null } }).catch(() => {});
  const ok = await sendGiftToRecipient(id).catch(() => false);
  revalidatePath("/admin/gift-cards");
  back(ok ? "Sent." : "Could not send it. Check the email settings, or copy the link and send it yourself.", ok ? "ok" : "error");
}

/** The terms guests read before buying, and that sit on every card. */
export async function saveGiftTermsAction(fd: FormData) {
  await gate();
  const terms = str(fd, "terms").slice(0, 6000);
  await prisma.siteSettings.update({ where: { id: 1 }, data: { giftCardTerms: terms } });
  revalidatePath("/gift-cards");
  revalidatePath("/admin/gift-cards");
  back("Terms saved. They are live on the website now.");
}
