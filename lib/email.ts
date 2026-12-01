import "server-only";
import nodemailer from "nodemailer";
import { prisma } from "./prisma";
import { GRANTABLE, parsePerms } from "./perms";
import { loadSecrets } from "./secrets";
import { formatDate, money } from "./booking";

/**
 * Sending email to guests.
 *
 * We send through Resend. It goes out over an ordinary web request, so
 * nothing depends on the server's mail ports being open, and because the
 * domain is signed properly, far less of it lands in a guest's spam folder
 * than it would from a shared hotel mailbox.
 *
 * The key is an environment variable set in Plesk, never the database, so it
 * never reaches the git repository:
 *
 *   RESEND_API_KEY   the re_... key from resend.com
 *
 * An ordinary mailbox still works instead if it is ever wanted, using
 * SMTP_HOST / SMTP_PORT / SMTP_USER / SMTP_PASSWORD.
 *
 * With neither set, the site simply does not send email. Everything else
 * carries on working and the admin screens say so plainly.
 */

export type EmailProvider = "resend" | "smtp" | null;

export function emailProvider(): EmailProvider {
  loadSecrets();
  if (process.env.RESEND_API_KEY) return "resend";
  if (process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASSWORD) return "smtp";
  return null;
}

export function emailConfigured() {
  return emailProvider() !== null;
}

function transport() {
  const port = Number(process.env.SMTP_PORT || 465);
  return nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port,
    secure: port === 465,
    auth: { user: process.env.SMTP_USER!, pass: process.env.SMTP_PASSWORD! },
  });
}

async function resend(path: string, init?: RequestInit) {
  return fetch(`https://api.resend.com${path}`, {
    ...init,
    cache: "no-store",
    headers: {
      Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
      "Content-Type": "application/json",
      ...(init?.headers || {}),
    },
  });
}

/** The domain part of whatever address guests will see us sending from. */
function domainOf(addr: string) {
  return (addr.split("@")[1] || "").trim().toLowerCase();
}

/**
 * Check email is actually working, for the admin screen. With Resend this is
 * worth more than a connection test: it also says whether the domain has been
 * verified, which is the thing that quietly stops email going out.
 */
export async function verifyEmail(): Promise<{ ok: boolean; message: string }> {
  const provider = emailProvider();
  if (!provider) {
    return { ok: false, message: "No email account is set up yet, so no email is being sent." };
  }

  if (provider === "smtp") {
    try {
      await transport().verify();
      return { ok: true, message: `Connected to ${process.env.SMTP_HOST} as ${process.env.SMTP_USER}. Email is working.` };
    } catch (e) {
      return { ok: false, message: `The mailbox refused the connection: ${e instanceof Error ? e.message : "unknown error"}` };
    }
  }

  try {
    const res = await resend("/domains");
    if (res.status === 401 || res.status === 403) {
      return { ok: false, message: "Resend did not recognise that key. Check it was pasted in full, and that the app has been restarted since it was added." };
    }
    if (!res.ok) {
      return { ok: false, message: `Resend answered with an error (${res.status}). Worth trying again in a moment.` };
    }
    const body = await res.json() as { data?: { name: string; status: string }[] };
    const domains = body.data || [];
    const s = await prisma.siteSettings.findUnique({ where: { id: 1 }, select: { emailFromAddr: true, email: true } });
    const sending = domainOf(s?.emailFromAddr || s?.email || "");
    if (!sending) return { ok: true, message: "Resend is connected." };

    const match = domains.find((d) => d.name.toLowerCase() === sending);
    if (!match) {
      return {
        ok: false,
        message: `Resend is connected, but ${sending} has not been added to it, so anything sent from that address will be refused. Add the domain in Resend and put the DNS records it gives you into IONOS.`,
      };
    }
    if (match.status !== "verified") {
      return {
        ok: false,
        message: `Resend is connected and ${sending} has been added, but it is still showing as "${match.status}". The DNS records need to go into IONOS, then press Verify in Resend. It can take up to an hour to come through.`,
      };
    }
    return { ok: true, message: `Resend is connected and ${sending} is verified. Email is working.` };
  } catch (e) {
    return { ok: false, message: `Could not reach Resend: ${e instanceof Error ? e.message : "unknown error"}` };
  }
}

type SendArgs = { to: string; subject: string; heading: string; body: string[]; button?: { label: string; url: string } };

/** One plain, readable layout for every email we send. */
function html(s: { siteName: string; phone: string; email: string; navy: string; gold: string },
  args: SendArgs) {
  const paragraphs = args.body
    .map((p) => `<p style="margin:0 0 16px;line-height:1.6;color:#1b252f;font-size:15px">${p}</p>`)
    .join("");
  const button = args.button
    ? `<p style="margin:28px 0"><a href="${args.button.url}" style="background:${s.gold};color:${s.navy};text-decoration:none;font-weight:bold;padding:14px 28px;display:inline-block">${args.button.label}</a></p>`
    : "";

  return `<!doctype html><html><body style="margin:0;padding:0;background:#f6ede3">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f6ede3;padding:24px 12px">
<tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff">
<tr><td style="background:${s.navy};padding:24px;text-align:center">
  <span style="color:#ffffff;font-size:20px;letter-spacing:2px;text-transform:uppercase">${s.siteName}</span>
</td></tr>
<tr><td style="padding:32px 28px">
  <h1 style="margin:0 0 20px;font-size:21px;color:${s.navy};font-weight:normal">${args.heading}</h1>
  ${paragraphs}${button}
</td></tr>
<tr><td style="background:#f6ede3;padding:20px 28px;text-align:center;color:#55606c;font-size:13px;line-height:1.6">
  ${s.siteName}<br>${s.phone} &nbsp;|&nbsp; <a href="mailto:${s.email}" style="color:#55606c">${s.email}</a>
</td></tr>
</table></td></tr></table></body></html>`;
}

/**
 * The plain text version of an email body.
 *
 * Some people read email with pictures and styling turned off, and some
 * spam filters only look at this part. Line breaks have to survive, and an
 * entity like &nbsp; has to come out as a space rather than as the word.
 */
function plain(body: string) {
  return body
    // Keep link addresses: a photograph the guest cannot open is no evidence.
    .replace(/<a [^>]*href="([^"]+)"[^>]*>(.*?)<\/a>/gi, "$2: $1")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>\s*<p[^>]*>/gi, "\n\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&minus;/g, "-")
    .replace(/&pound;/g, "£")
    .replace(/&rsquo;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/[ \t]+\n/g, "\n");
}

/** Send one email. Never throws: a failure must not lose a booking. */
export async function sendEmail(args: SendArgs): Promise<boolean> {
  if (!emailConfigured() || !args.to) return false;
  try {
    const s = await prisma.siteSettings.findUnique({ where: { id: 1 } });
    if (!s) return false;
    const brand = {
      siteName: s.siteName, phone: s.phone, email: s.email,
      navy: s.navyColor || "#0a416c", gold: s.goldColor || "#ba9667",
    };
    const addr = s.emailFromAddr || process.env.SMTP_USER || s.email;
    const from = `"${s.emailFromName || s.siteName}" <${addr}>`;
    const text = `${args.heading}\n\n${plain(args.body.join("\n\n"))}` +
      (args.button ? `\n\n${args.button.label}: ${args.button.url}` : "") +
      `\n\n${s.siteName}\n${s.phone}\n${s.email}`;

    if (emailProvider() === "resend") {
      const res = await resend("/emails", {
        method: "POST",
        body: JSON.stringify({
          from,
          to: [args.to],
          reply_to: s.email || undefined,
          subject: args.subject,
          text,
          html: html(brand, args),
        }),
      });
      if (!res.ok) {
        console.error("Resend refused the email:", res.status, (await res.text()).slice(0, 500));
        return false;
      }
      return true;
    }

    await transport().sendMail({
      from,
      to: args.to,
      replyTo: s.email || undefined,
      subject: args.subject,
      text,
      html: html(brand, args),
    });
    return true;
  } catch (e) {
    console.error("Email failed to send:", e);
    return false;
  }
}

/** Record which emails a booking has had, so none is sent twice. */
async function markSent(bookingId: string, kind: string) {
  const b = await prisma.booking.findUnique({ where: { id: bookingId }, select: { guestEmailsSent: true } });
  const sent = new Set((b?.guestEmailsSent || "").split(",").filter(Boolean));
  sent.add(kind);
  await prisma.booking.update({ where: { id: bookingId }, data: { guestEmailsSent: [...sent].join(",") } });
}

type BookingWithRoom = Awaited<ReturnType<typeof bookingFor>>;
function bookingFor(id: string) {
  return prisma.booking.findUnique({ where: { id }, include: { room: true } });
}

function stayLines(b: NonNullable<BookingWithRoom>, s: { checkInTime: string; checkOutTime: string }) {
  return [
    `<strong>${b.room.name}</strong><br>` +
    `Arrive ${formatDate(b.checkIn)} from ${s.checkInTime}<br>` +
    `Leave ${formatDate(b.checkOut)} by ${s.checkOutTime}<br>` +
    `${b.nights} night${b.nights === 1 ? "" : "s"}, ${b.adults} adult${b.adults === 1 ? "" : "s"}` +
    `${b.children ? ` and ${b.children} child${b.children === 1 ? "" : "ren"}` : ""}<br>` +
    `${b.mealPlanName}<br>` +
    (b.giftCredit > 0
      ? `Gift card ${b.giftCardCode} &minus;${money(b.giftCredit)}<br>` +
        `${b.total > 0 ? `Paid by card ${money(b.total)}` : "Paid in full by gift card"}<br>`
      : `Total ${money(b.total)}<br>`) +
    `Reference <strong>${b.reference}</strong>`,
  ];
}

/** "We have your request" - sent as soon as a booking is made. */
export async function sendBookingReceived(bookingId: string) {
  const [b, s] = await Promise.all([bookingFor(bookingId), prisma.siteSettings.findUnique({ where: { id: 1 } })]);
  if (!b || !s) return;

  const waiting = b.status === "awaiting_approval";
  const ok = await sendEmail({
    to: b.guestEmail,
    subject: waiting
      ? `We have your booking request - ${b.reference}`
      : `Your booking is confirmed - ${b.reference}`,
    heading: waiting ? `Thank you, ${b.guestName.split(" ")[0]}` : `You are booked in, ${b.guestName.split(" ")[0]}`,
    body: [
      waiting
        ? "Thank you for choosing us. We have your request and one of the team will confirm it shortly, usually the same day. Your card has been authorised but nothing has been taken yet."
        : "Thank you for booking with us. Everything is confirmed and we look forward to seeing you.",
      ...stayLines(b, s),
      "If you need to change anything, just reply to this email or give us a ring.",
    ],
  });
  if (ok) await markSent(bookingId, "received");
}

/** "Your booking is confirmed" - sent when the hotel approves it. */
export async function sendBookingApproved(bookingId: string) {
  const [b, s] = await Promise.all([bookingFor(bookingId), prisma.siteSettings.findUnique({ where: { id: 1 } })]);
  if (!b || !s) return;

  const ok = await sendEmail({
    to: b.guestEmail,
    subject: `Your booking is confirmed - ${b.reference}`,
    heading: `You are all set, ${b.guestName.split(" ")[0]}`,
    body: [
      "Your booking is confirmed and your card has now been charged. We look forward to welcoming you.",
      ...stayLines(b, s),
      s.addressLine1
        ? `You will find us at ${s.addressLine1}, ${s.addressLine2}, ${s.town} ${s.postcode}. There is free parking on site.`
        : "",
    ].filter(Boolean),
  });
  if (ok) await markSent(bookingId, "approved");
}

/** "We are sorry" - sent when the hotel cannot take the booking. */
export async function sendBookingDeclined(bookingId: string) {
  const [b, s] = await Promise.all([bookingFor(bookingId), prisma.siteSettings.findUnique({ where: { id: 1 } })]);
  if (!b || !s) return;

  const ok = await sendEmail({
    to: b.guestEmail,
    subject: `About your booking request - ${b.reference}`,
    heading: "We are very sorry",
    body: [
      `Unfortunately we are not able to take your booking for ${formatDate(b.checkIn)}.`,
      b.declinedReason ? `<em>${b.declinedReason}</em>` : "",
      "Nothing has been charged. The authorisation on your card has been released and any hold will clear within a few days.",
      `Do please call us on ${s.phone} if you would like to look at other dates. We would be glad to help.`,
    ].filter(Boolean),
  });
  if (ok) await markSent(bookingId, "declined");
}

/** The Google review request, the day after checkout. */
export async function sendReviewRequest(bookingId: string) {
  const [b, s] = await Promise.all([bookingFor(bookingId), prisma.siteSettings.findUnique({ where: { id: 1 } })]);
  if (!b || !s || !s.googleReviewUrl) return false;

  const custom = s.reviewEmailBody.trim();
  const ok = await sendEmail({
    to: b.guestEmail,
    subject: s.reviewEmailSubject || `How was your stay at ${s.siteName}?`,
    heading: `Thank you for staying with us, ${b.guestName.split(" ")[0]}`,
    body: custom
      ? custom.split("\n").filter(Boolean)
      : [
          "We hope you enjoyed your time in the Wye Valley and that you travelled home safely.",
          "If you have a minute, a short review on Google would mean a great deal to us. We are a small family run hotel and it genuinely helps other people find us.",
          "Thank you again, and we hope to see you back before long.",
        ],
    button: { label: "Leave a review", url: s.googleReviewUrl },
  });
  if (ok) {
    await prisma.booking.update({ where: { id: bookingId }, data: { reviewEmailSentAt: new Date() } });
    await markSent(bookingId, "review");
  }
  return ok;
}

/** Tell the hotel a booking has come in. */
export async function notifyHotel(bookingId: string) {
  const [b, s] = await Promise.all([bookingFor(bookingId), prisma.siteSettings.findUnique({ where: { id: 1 } })]);
  if (!b || !s) return;
  const to = s.notifyEmail || s.email;
  if (!to || !s.notifyOnBooking) return;

  await sendEmail({
    to,
    subject: `${b.status === "awaiting_approval" ? "Booking to approve" : "New booking"}: ${b.guestName}, ${formatDate(b.checkIn, { day: "numeric", month: "short" })}`,
    heading: b.status === "awaiting_approval" ? "A booking is waiting for your approval" : "New booking",
    body: [
      ...stayLines(b, s),
      `${b.guestName}<br>${b.guestEmail}${b.guestPhone ? `<br>${b.guestPhone}` : ""}`,
      b.notes ? `Their note: ${b.notes}` : "",
    ].filter(Boolean),
    button: { label: "Open the booking", url: `${(s.siteUrl || "").replace(/\/$/, "")}/admin/bookings/${b.id}` },
  });
}

/** "Your booking has been cancelled" - sent when the hotel cancels a stay. */
export async function sendBookingCancelled(bookingId: string, refunded: number) {
  const [b, s] = await Promise.all([bookingFor(bookingId), prisma.siteSettings.findUnique({ where: { id: 1 } })]);
  if (!b || !s) return;

  const ok = await sendEmail({
    to: b.guestEmail,
    subject: `Your booking has been cancelled - ${b.reference}`,
    heading: "Your booking has been cancelled",
    body: [
      `We are sorry to let you know that your stay on ${formatDate(b.checkIn)} has been cancelled.`,
      ...stayLines(b, s),
      refunded > 0
        ? `We have refunded ${money(refunded)} to the card you paid with. It usually takes three to five working days to appear on your statement.`
        : "If a refund is due, we will be in touch about it separately.",
      `If this is not what you expected, please call us on ${s.phone} and we will put it right.`,
    ],
  });
  if (ok) await markSent(bookingId, "cancelled");
}

/** Tell the hotel somebody has sent an enquiry through the website. */
export async function notifyNewMessage(messageId: string) {
  const [m, s] = await Promise.all([
    prisma.message.findUnique({ where: { id: messageId } }),
    prisma.siteSettings.findUnique({ where: { id: 1 } }),
  ]);
  if (!m || !s) return;
  const to = s.notifyEmail || s.email;
  if (!to || !s.notifyOnMessage) return;

  await sendEmail({
    to,
    subject: `Website enquiry from ${m.name}${m.subject ? ` about ${m.subject}` : ""}`,
    heading: "Someone has sent you a message",
    body: [
      `<strong>${m.name}</strong>${m.email ? `<br>${m.email}` : ""}${m.phone ? `<br>${m.phone}` : ""}` +
        `${m.subject ? `<br>About: ${m.subject}` : ""}`,
      m.body.replace(/\n/g, "<br>"),
      m.email ? `Reply straight to <a href="mailto:${m.email}">${m.email}</a>.` : "",
    ].filter(Boolean),
    button: { label: "Open your inbox", url: `${(s.siteUrl || "").replace(/\/$/, "")}/admin/messages` },
  });
}

/**
 * The email that carries an admin invitation.
 *
 * Returns false rather than throwing when email is not set up, so the Team
 * page can fall back to "copy this link and send it yourself".
 */
export async function sendAdminInvite(inviteId: string): Promise<boolean> {
  const [invite, s] = await Promise.all([
    prisma.adminInvite.findUnique({ where: { id: inviteId } }),
    prisma.siteSettings.findUnique({ where: { id: 1 } }),
  ]);
  if (!invite || !s) return false;

  const base = (s.siteUrl || "https://paddockshotel.com").replace(/\/$/, "");
  const url = `${base}/admin/invite/${invite.token}`;
  const sections = parsePerms(invite.permsJson)
    .map((k) => GRANTABLE.find((i) => i.key === k)?.label)
    .filter(Boolean);
  const list =
    invite.role === "owner"
      ? "You will have full access, including managing the team."
      : sections.length
        ? `You will be able to see: ${sections.join(", ")}.`
        : "";

  return sendEmail({
    to: invite.email,
    subject: `You have been invited to the ${s.siteName} admin panel`,
    heading: `${invite.invitedBy || s.siteName} has invited you`,
    body: [
      `You have been given access to the admin panel for <strong>${s.siteName}</strong>, where the website, rooms and bookings are managed.`,
      list,
      "Use the button below to choose your own password. The link works for seven days and can only be used once.",
      `If you were not expecting this, you can ignore this email and nothing will happen.`,
    ].filter(Boolean),
    button: { label: "Set up your account", url },
  });
}

/**
 * The hotel's answer to an enquiry, sent from the website.
 *
 * The old Reply button was a mailto: link, which opened whatever mail app
 * the device happened to have, sent nothing from the hotel's own address and
 * left no record. This sends it properly, from reception, and keeps a copy
 * against the enquiry so anyone can see what was said.
 */
export async function sendEnquiryReply(messageId: string, body: string) {
  const [m, s] = await Promise.all([
    prisma.message.findUnique({ where: { id: messageId } }),
    prisma.siteSettings.findUnique({ where: { id: 1 } }),
  ]);
  if (!m || !s || !m.email) return false;

  const theirs = m.body.replace(/\s+/g, " ").trim();
  return sendEmail({
    to: m.email,
    subject: m.subject ? `Re: ${m.subject}` : `Re: your enquiry`,
    heading: `Hello ${m.name.split(" ")[0]}`,
    body: [
      body.replace(/\n/g, "<br>"),
      `<span style="color:#6b7280;font-size:13px">You wrote: &ldquo;${
        theirs.length > 300 ? theirs.slice(0, 300) + "..." : theirs
      }&rdquo;</span>`,
      `Just reply to this email if you need anything else, or call us on ${s.phone}.`,
    ],
  });
}

/** The hotel's chat reply, for a visitor who has since closed the page. */
export async function sendChatReplyByEmail(conversationId: string, body: string) {
  const [c, s] = await Promise.all([
    prisma.chatConversation.findUnique({ where: { id: conversationId } }),
    prisma.siteSettings.findUnique({ where: { id: 1 } }),
  ]);
  if (!c || !s || !c.visitorEmail) return false;

  return sendEmail({
    to: c.visitorEmail,
    subject: `Re: your message to ${s.siteName}`,
    heading: `Hello ${(c.visitorName || "there").split(" ")[0]}`,
    body: [
      "You asked us something in the chat window and had gone by the time we answered, so here is our reply.",
      body.replace(/\n/g, "<br>"),
      `Reply to this email or call us on ${s.phone} and we will pick it up.`,
    ],
  });
}

// ── Damage claims ────────────────────────────────────────────────────────
//
// A charge for damage is the most likely of any to be queried, so every one
// of these emails is itemised, says plainly what will happen next, and gives
// the guest a way to object before any money moves.

function claimFor(id: string) {
  return prisma.damageClaim.findUnique({
    where: { id },
    include: { lines: { orderBy: { createdAt: "asc" } }, booking: { include: { room: true } } },
  });
}

/** The itemised breakdown, as one block of a damage email. */
function claimLines(
  claim: { reference: string; total: number; lines: { description: string; amount: number; photoUrl: string }[] },
  base: string,
) {
  const rows = claim.lines
    .map((l) =>
      `${l.description}: <strong>${money(l.amount)}</strong>` +
      (l.photoUrl ? ` (<a href="${base}${l.photoUrl}" style="color:#55606c">photo</a>)` : ""))
    .join("<br>");
  return `${rows}<br><br>Total: <strong>${money(claim.total)}</strong>` +
    `<br>Claim reference: ${claim.reference}`;
}

/**
 * "Here is what we found, and here is what we will charge."
 *
 * Sent before any money is taken. The date it will be charged is in the
 * email, and so is the invitation to disagree.
 */
export async function sendDamageNotice(claimId: string) {
  const [claim, s] = await Promise.all([claimFor(claimId), prisma.siteSettings.findUnique({ where: { id: 1 } })]);
  if (!claim || !s) return false;
  const b = claim.booking;
  const base = (s.siteUrl || "https://paddockshotel.com").replace(/\/$/, "");
  const due = claim.dueAt
    ? formatDate(claim.dueAt.toISOString().slice(0, 10), { weekday: "long", day: "numeric", month: "long" })
    : "in a few days";

  return sendEmail({
    to: b.guestEmail,
    subject: `About your recent stay - ${b.reference}`,
    heading: `A charge we need to tell you about, ${b.guestName.split(" ")[0]}`,
    body: [
      claim.noteToGuest || "Thank you for staying with us. After you left we found some damage in the room, and we are sorry to have to raise it with you.",
      `Here is exactly what we found and what it costs us to put right:`,
      claimLines(claim, base),
      `Unless we hear from you, we will charge this to the card you booked with on <strong>${due}</strong>.` +
        (b.cardLast4 ? ` That is the ${cardWords(b)}.` : ""),
      `If you think any of this is wrong, or you would like to talk it through, please reply to this email or ring us on ${s.phone} before then and we will not take anything while we look into it.`,
      "We charge only what it actually costs us to put right, never more.",
    ],
  });
}

function cardWords(b: { cardBrand: string; cardLast4: string }) {
  const brand = b.cardBrand
    ? b.cardBrand.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())
    : "card";
  return `${brand} ending ${b.cardLast4}`;
}

/** The receipt, sent the moment the money is actually taken. */
export async function sendDamageCharged(claimId: string) {
  const [claim, s] = await Promise.all([claimFor(claimId), prisma.siteSettings.findUnique({ where: { id: 1 } })]);
  if (!claim || !s) return false;
  const b = claim.booking;
  const base = (s.siteUrl || "https://paddockshotel.com").replace(/\/$/, "");

  return sendEmail({
    to: b.guestEmail,
    subject: `Receipt for ${money(claim.total)} - ${claim.reference}`,
    heading: "Your receipt",
    body: [
      `We have taken ${money(claim.total)} from ${b.cardLast4 ? `the ${cardWords(b)}` : "your card"} for the damage from your stay on ${formatDate(b.checkIn)}. This email is your receipt.`,
      claimLines(claim, base),
      `It will show on your statement as ${s.siteName}.`,
      `If you believe this is wrong, please ring us on ${s.phone} and we will look into it straight away.`,
    ],
  });
}

/**
 * "Please pay here instead." Sent when the card on file will not take the
 * charge, or when there was never a card to take, as with a phone booking.
 */
export async function sendDamagePayRequest(claimId: string) {
  const [claim, s] = await Promise.all([claimFor(claimId), prisma.siteSettings.findUnique({ where: { id: 1 } })]);
  if (!claim || !s || !claim.payLinkUrl) return false;
  const b = claim.booking;
  const base = (s.siteUrl || "https://paddockshotel.com").replace(/\/$/, "");

  return sendEmail({
    to: b.guestEmail,
    subject: `Payment request for ${money(claim.total)} - ${claim.reference}`,
    heading: "A payment request",
    body: [
      claim.noteToGuest || `Following your stay on ${formatDate(b.checkIn)}, there is ${money(claim.total)} to settle for damage in the room.`,
      claimLines(claim, base),
      "You can pay securely by card using the button below. It goes to our payment provider, Stripe, not to us, so your card details are never seen by the hotel.",
      `If you think any of this is wrong, please reply to this email or ring us on ${s.phone} instead of paying, and we will look into it.`,
    ],
    button: { label: `Pay ${money(claim.total)} securely`, url: claim.payLinkUrl },
  });
}

/** "Forget it." Sent when a claim the guest already knows about is dropped. */
export async function sendDamageCancelled(claimId: string) {
  const [claim, s] = await Promise.all([claimFor(claimId), prisma.siteSettings.findUnique({ where: { id: 1 } })]);
  if (!claim || !s) return false;
  const b = claim.booking;

  return sendEmail({
    to: b.guestEmail,
    subject: `Good news about ${claim.reference}`,
    heading: "We are not going to charge you",
    body: [
      `We wrote to you about damage following your stay on ${formatDate(b.checkIn)}. We have looked at it again and we are not going to charge you anything, so there is nothing for you to do.`,
      claim.cancelReason ? `Our note: ${claim.cancelReason}` : "",
      "Nothing has been taken from your card, and the claim is now closed.",
      `Sorry for the worry. We hope to see you again.`,
    ].filter(Boolean),
  });
}

/** Tell the hotel a guest has queried a damage claim, or paid one. */
export async function notifyHotelDamage(claimId: string, what: "queried" | "paid" | "failed") {
  const [claim, s] = await Promise.all([claimFor(claimId), prisma.siteSettings.findUnique({ where: { id: 1 } })]);
  if (!claim || !s) return false;
  const to = s.notifyEmail || s.email;
  if (!to) return false;
  const b = claim.booking;
  const words = {
    queried: "A guest has queried a damage claim",
    paid: "A guest has paid a damage claim",
    failed: "A damage claim could not be charged",
  }[what];

  return sendEmail({
    to,
    subject: `${words}: ${b.guestName}, ${claim.reference}`,
    heading: words,
    body: [
      `${claim.reference}, ${money(claim.total)}, booking ${b.reference}.`,
      `${b.guestName}<br>${b.guestEmail}${b.guestPhone ? `<br>${b.guestPhone}` : ""}`,
      what === "failed" && claim.lastError ? `Stripe said: ${claim.lastError}` : "",
    ].filter(Boolean),
    button: {
      label: "Open the booking",
      url: `${(s.siteUrl || "").replace(/\/$/, "")}/admin/bookings/${b.id}`,
    },
  });
}
