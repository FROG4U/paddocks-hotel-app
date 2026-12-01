"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { prisma } from "./prisma";
import { currentAdmin } from "./auth";
import { can } from "./perms";
import { money } from "./booking";
import { saveUploadedImage, UploadError } from "./upload";
import {
  chargeClaim, createPayLink, ensureDraft, getClaim, retotal,
} from "./damage";
import {
  notifyHotelDamage, sendDamageCancelled, sendDamageCharged, sendDamageNotice,
  sendDamagePayRequest,
} from "./email";

/**
 * The buttons on the damage panel of a booking.
 *
 * Raising and itemising a claim needs the Bookings section. Actually taking
 * money needs to be the owner: a card charge is the one thing on this site
 * that cannot be undone with a click, so it does not sit behind the same
 * tick box as editing a room description.
 */

async function requireAuth(perm = "bookings") {
  const a = await currentAdmin();
  if (!a) redirect("/admin/login");
  if (perm && !can(a, perm)) redirect("/admin?denied=" + encodeURIComponent(perm));
  return a;
}

async function requireOwnerHere(bookingId: string) {
  const a = await currentAdmin();
  if (!a) redirect("/admin/login");
  if (a.role !== "owner") {
    back(bookingId, {
      error: "Only the owner account can charge a card. Raise the claim and send the guest the breakdown, and the owner can take the money.",
    });
  }
  return a;
}

const str = (fd: FormData, k: string) => {
  const v = fd.get(k);
  return typeof v === "string" ? v.trim() : "";
};

/** "95" or "95.50" or "£95" in pounds, to pence. */
const pence = (fd: FormData, k: string) => {
  const n = parseFloat(str(fd, k).replace(/[£,\s]/g, ""));
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) : 0;
};

function back(bookingId: string, params: Record<string, string>): never {
  const q = new URLSearchParams(params).toString();
  redirect(`/admin/bookings/${bookingId}${q ? `?${q}` : ""}#damage`);
}

function who(a: { name: string | null; email: string }) {
  return a.name || a.email;
}

// ── Building the claim up ────────────────────────────────────────────────

/** Add one item: what was damaged, what it costs, and a photograph. */
export async function addDamageLineAction(fd: FormData) {
  const a = await requireAuth();
  const bookingId = str(fd, "bookingId");
  const description = str(fd, "description");
  const amount = pence(fd, "amount");

  if (!description) back(bookingId, { error: "Say what the damage is, so the guest can see what they are being charged for." });
  if (!amount) back(bookingId, { error: "Put in what it costs to put right, in pounds." });

  const claim = await ensureDraft(bookingId, who(a));
  if (claim.status !== "draft") {
    back(bookingId, { error: "That claim has already gone to the guest, so it cannot be changed. Raise a new one instead." });
  }

  const photoFile = fd.get("photo");
  let photoUrl = "";
  if (photoFile instanceof File && photoFile.size > 0) {
    try {
      photoUrl = (await saveUploadedImage(photoFile, `damage-${claim.reference}`)) || "";
    } catch (e) {
      back(bookingId, {
        error: e instanceof UploadError ? e.message : "That photo could not be saved. The line has not been added.",
      });
    }
  }

  await prisma.damageLine.create({
    data: { claimId: claim.id, description, amount, photoUrl },
  });
  await retotal(claim.id);
  revalidatePath(`/admin/bookings/${bookingId}`);
  back(bookingId, { dmgsaved: "Added." });
}

export async function removeDamageLineAction(fd: FormData) {
  await requireAuth();
  const bookingId = str(fd, "bookingId");
  const id = str(fd, "lineId");
  const line = await prisma.damageLine.findUnique({ where: { id }, include: { claim: true } });
  if (!line) back(bookingId, {});
  if (line!.claim.status !== "draft") {
    back(bookingId, { error: "That claim has already gone to the guest, so it cannot be changed." });
  }
  await prisma.damageLine.delete({ where: { id } });
  await retotal(line!.claimId);
  revalidatePath(`/admin/bookings/${bookingId}`);
  back(bookingId, { dmgsaved: "Removed." });
}

// ── Telling the guest ────────────────────────────────────────────────────

/**
 * Email the guest the breakdown and start the clock. Nothing is charged
 * here: the card is taken when the notice period runs out, or sooner if the
 * owner presses the button.
 */
export async function notifyDamageClaimAction(fd: FormData) {
  const a = await requireAuth();
  const bookingId = str(fd, "bookingId");
  const claimId = str(fd, "claimId");
  const claim = await getClaim(claimId);
  if (!claim) back(bookingId, {});
  if (claim!.status !== "draft") back(bookingId, { error: "The guest has already been told about that claim." });
  if (claim!.total <= 0) back(bookingId, { error: "Add at least one line before telling the guest." });
  if (!claim!.booking.guestEmail) {
    back(bookingId, { error: "There is no email address on this booking, so the guest cannot be told. Ring them instead, and use the payment request once you have an address." });
  }

  const s = await prisma.siteSettings.findUnique({ where: { id: 1 } });
  const days = Math.max(1, s?.damageNoticeDays ?? 3);
  const dueAt = new Date(Date.now() + days * 24 * 60 * 60 * 1000);

  // The due date has to be on the claim before the email is written, because
  // the email tells the guest the date. The status is left alone until the
  // email has actually gone: a claim that says "notified" when the guest was
  // never told would be charged by the daily job out of a clear sky.
  await prisma.damageClaim.update({
    where: { id: claimId },
    data: {
      dueAt,
      noteToGuest: str(fd, "noteToGuest"),
      raisedBy: claim!.raisedBy || who(a),
    },
  });

  const sent = await sendDamageNotice(claimId);
  if (!sent) {
    // Put it back exactly as it was. Nothing is now counting down.
    await prisma.damageClaim.update({
      where: { id: claimId },
      data: { dueAt: null },
    });
    revalidatePath(`/admin/bookings/${bookingId}`);
    back(bookingId, {
      error: "The email did not go out, so the claim is still a draft and nothing is counting down. Check the email settings in Contact & Settings, then try again.",
    });
  }

  await prisma.damageClaim.update({
    where: { id: claimId },
    data: { status: "notified", notifiedAt: new Date() },
  });
  revalidatePath(`/admin/bookings/${bookingId}`);
  back(bookingId, {
    dmgsaved: `Breakdown emailed to the guest. The card will be charged on ${dueAt.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" })} unless they query it.`,
  });
}

/** Send the breakdown again, for when the first one went astray. */
export async function resendDamageNoticeAction(fd: FormData) {
  await requireAuth();
  const bookingId = str(fd, "bookingId");
  const claimId = str(fd, "claimId");
  const sent = await sendDamageNotice(claimId);
  back(bookingId, sent
    ? { dmgsaved: "Breakdown sent again." }
    : { error: "That email would not send. Check the email settings." });
}

/**
 * The guest has come back and disagreed. Stop the clock: nothing is taken
 * from somebody who has objected until a person has looked at it.
 */
export async function queryDamageClaimAction(fd: FormData) {
  const a = await requireAuth();
  const bookingId = str(fd, "bookingId");
  const claimId = str(fd, "claimId");
  await prisma.damageClaim.updateMany({
    where: { id: claimId, status: "notified" },
    data: { status: "queried", queriedAt: new Date(), cancelledBy: who(a) },
  });
  revalidatePath(`/admin/bookings/${bookingId}`);
  back(bookingId, { dmgsaved: "Put on hold. Nothing will be charged while it is queried." });
}

// ── Taking the money ────────────────────────────────────────────────────

/** Charge the card the guest left on file. Owner only. */
export async function chargeDamageClaimAction(fd: FormData) {
  const bookingId = str(fd, "bookingId");
  const a = await requireOwnerHere(bookingId);
  const claimId = str(fd, "claimId");
  const claim = await getClaim(claimId);
  if (!claim) back(bookingId, {});

  // The guest must have been told first. This is the whole point of the
  // design, so it is enforced here and not only by hiding the button.
  if (claim!.status === "draft") {
    back(bookingId, { error: "Send the guest the breakdown first. They have to have had the chance to query it before the card is charged." });
  }

  const out = await chargeClaim(claimId, who(a));
  revalidatePath(`/admin/bookings/${bookingId}`);
  if (out.ok) {
    sendDamageCharged(claimId).catch(() => {});
    back(bookingId, { dmgsaved: `Charged ${money(claim!.total)}. The guest has been emailed a receipt.` });
  }
  back(bookingId, { error: out.message });
}

/**
 * Email the guest a Stripe page to pay on themselves. Used when the card on
 * file is refused or there was never one, as with a booking made by phone.
 */
export async function payLinkDamageClaimAction(fd: FormData) {
  const a = await requireAuth();
  const bookingId = str(fd, "bookingId");
  const claimId = str(fd, "claimId");
  const claim = await getClaim(claimId);
  if (!claim) back(bookingId, {});
  if (claim!.total <= 0) back(bookingId, { error: "Add at least one line first." });
  if (!claim!.booking.guestEmail) {
    back(bookingId, { error: "There is no email address on this booking, so no payment request can be sent." });
  }

  // Sending a payment request is itself telling the guest, so a draft can
  // go straight out this way.
  if (claim!.status === "draft") {
    await prisma.damageClaim.update({
      where: { id: claimId },
      data: { notifiedAt: new Date(), noteToGuest: str(fd, "noteToGuest"), raisedBy: claim!.raisedBy || who(a) },
    });
  }

  const link = await createPayLink(claimId);
  if (!link.ok) back(bookingId, { error: link.message });

  const sent = await sendDamagePayRequest(claimId);
  revalidatePath(`/admin/bookings/${bookingId}`);
  back(bookingId, sent
    ? { dmgsaved: `Payment request for ${money(claim!.total)} emailed to the guest.` }
    : { error: "The payment page was made but the email did not go out. Copy the link from this page and send it yourself." });
}

/** Drop the claim. Tells the guest if they already knew about it. */
export async function cancelDamageClaimAction(fd: FormData) {
  const a = await requireAuth();
  const bookingId = str(fd, "bookingId");
  const claimId = str(fd, "claimId");
  const claim = await getClaim(claimId);
  if (!claim) back(bookingId, {});
  if (claim!.status === "charged" || claim!.status === "paid") {
    back(bookingId, { error: "That has already been paid. To give the money back, refund it in Stripe." });
  }

  const toldAlready = !!claim!.notifiedAt;
  await prisma.damageClaim.update({
    where: { id: claimId },
    data: {
      status: "cancelled",
      cancelledAt: new Date(),
      cancelledBy: who(a),
      cancelReason: str(fd, "reason"),
    },
  });
  if (toldAlready && claim!.booking.guestEmail) {
    sendDamageCancelled(claimId).catch(() => {});
  }
  revalidatePath(`/admin/bookings/${bookingId}`);
  back(bookingId, {
    dmgsaved: toldAlready
      ? "Claim dropped. The guest has been told there is nothing to pay."
      : "Claim dropped. The guest was never told, so no email has gone out.",
  });
}

// ── Settings ────────────────────────────────────────────────────────────

export async function saveDamageSettingsAction(fd: FormData) {
  await requireAuth("bookingSystem");
  const days = parseInt(str(fd, "damageNoticeDays"), 10);
  await prisma.siteSettings.update({
    where: { id: 1 },
    data: {
      damageCardOnFile: fd.get("damageCardOnFile") === "on",
      damageNoticeDays: Number.isFinite(days) && days >= 1 && days <= 30 ? days : 3,
      damageTerms: str(fd, "damageTerms"),
    },
  });
  revalidatePath("/", "layout");
  redirect("/admin/booking-system?saved=1#damage");
}

/** Used by the Stripe webhook path, kept here so it is all in one place. */
export async function noteDamagePaid(claimId: string) {
  await notifyHotelDamage(claimId, "paid").catch(() => {});
}
