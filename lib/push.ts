import "server-only";
import * as webpush from "web-push";
import { prisma } from "./prisma";
import { can, parsePerms } from "./perms";
import { loadSecrets } from "./secrets";

/**
 * Notifications on the hotel's phone.
 *
 * Email is slow to arrive and easy to miss, and at the moment it is not
 * sending at all. A push notification lands on the lock screen the second a
 * booking or an enquiry comes in, the way a text message would.
 *
 * Each device belongs to one person, so the alerts follow the same ticks as
 * the menu: whoever cannot see Bookings is not woken up about one.
 */

let configured: boolean | null = null;

function configure(): boolean {
  if (configured !== null) return configured;
  loadSecrets();
  const pub = process.env.VAPID_PUBLIC;
  const priv = process.env.VAPID_PRIVATE;
  const subject = process.env.VAPID_SUBJECT || "mailto:reception@paddockshotel.com";
  if (pub && priv) {
    try {
      webpush.setVapidDetails(subject, pub, priv);
      configured = true;
    } catch {
      configured = false;
    }
  } else {
    configured = false;
  }
  return configured;
}

export function pushPublicKey(): string {
  loadSecrets();
  return process.env.VAPID_PUBLIC || "";
}

export function pushConfigured(): boolean {
  loadSecrets();
  return !!(process.env.VAPID_PUBLIC && process.env.VAPID_PRIVATE);
}

export type PushPayload = { title: string; body: string; url?: string; tag?: string };

/**
 * Send to every device whose owner is allowed to see `perm`.
 * Best effort: a dead subscription is tidied away, nothing is ever thrown
 * back at the booking or the enquiry that triggered it.
 */
export async function notifyAdmins(perm: string, payload: PushPayload) {
  if (!configure()) return;

  const devices = await prisma.pushDevice.findMany({
    include: { admin: { select: { role: true, permsJson: true } } },
  });

  const wanted = devices.filter((d) =>
    can({ role: d.admin.role, perms: parsePerms(d.admin.permsJson) }, perm)
  );
  if (wanted.length === 0) return;

  const body = JSON.stringify(payload);
  await Promise.all(
    wanted.map(async (d) => {
      try {
        await webpush.sendNotification(
          { endpoint: d.endpoint, keys: { p256dh: d.p256dh, auth: d.auth } },
          body
        );
        await prisma.pushDevice.update({
          where: { id: d.id }, data: { lastSentAt: new Date() },
        }).catch(() => {});
      } catch (e: unknown) {
        const code = (e as { statusCode?: number })?.statusCode;
        // The browser has thrown the subscription away. Stop trying.
        if (code === 404 || code === 410) {
          await prisma.pushDevice.delete({ where: { id: d.id } }).catch(() => {});
        }
      }
    })
  );
}

/** A test notification, to this one person's devices only. */
export async function sendTestTo(adminId: string) {
  if (!configure()) return false;
  const devices = await prisma.pushDevice.findMany({ where: { adminId } });
  if (devices.length === 0) return false;

  const body = JSON.stringify({
    title: "Notifications are on",
    body: "This is how a new booking or enquiry will look.",
    url: "/admin",
    tag: "test",
  });
  let sent = 0;
  await Promise.all(
    devices.map(async (d) => {
      try {
        await webpush.sendNotification(
          { endpoint: d.endpoint, keys: { p256dh: d.p256dh, auth: d.auth } },
          body
        );
        sent++;
      } catch (e: unknown) {
        const code = (e as { statusCode?: number })?.statusCode;
        if (code === 404 || code === 410) {
          await prisma.pushDevice.delete({ where: { id: d.id } }).catch(() => {});
        }
      }
    })
  );
  return sent > 0;
}

const money = (p: number) => `£${(p / 100).toFixed(2).replace(/\.00$/, "")}`;

/** A booking has just come in from the website. */
export async function pushNewBooking(bookingId: string) {
  const b = await prisma.booking.findUnique({
    where: { id: bookingId },
    include: { room: { select: { name: true } } },
  }).catch(() => null);
  if (!b) return;

  const nights = Math.max(
    1,
    Math.round((Date.parse(b.checkOut) - Date.parse(b.checkIn)) / 86400000)
  );
  await notifyAdmins("bookings", {
    title: `New booking - ${b.room?.name || "a room"}`,
    body:
      `${b.guestName}, ${nights} night${nights === 1 ? "" : "s"} from ${b.checkIn}` +
      `${b.total ? ` - ${money(b.total)}` : ""}`,
    url: `/admin/bookings/${b.id}`,
    tag: `booking-${b.id}`,
  });
}

/** Someone has filled in the contact form, or asked the chat for a human. */
export async function pushNewEnquiry(messageId: string) {
  const m = await prisma.message.findUnique({ where: { id: messageId } }).catch(() => null);
  if (!m || m.spam) return;

  const first = m.body.replace(/\s+/g, " ").trim().slice(0, 110);
  await notifyAdmins("messages", {
    title: `Enquiry from ${m.name}`,
    body: (m.subject ? `${m.subject} - ` : "") + first,
    url: "/admin/messages",
    tag: `message-${m.id}`,
  });
}

/**
 * Someone is chatting on the website.
 *
 * Opens straight onto that conversation rather than the admin's front door,
 * because the whole point is to answer them while they are still there.
 */
export async function pushNewChat(conversationId: string, said?: string) {
  const c = await prisma.chatConversation.findUnique({
    where: { id: conversationId },
    select: { visitorName: true, topic: true, visitorPhone: true, visitorEmail: true },
  }).catch(() => null);
  if (!c) return;

  const who = c.visitorName || "A website visitor";
  await notifyAdmins("chat", {
    title: said ? `${who} is chatting` : `${who} started a chat`,
    body: said
      ? said.replace(/\s+/g, " ").trim().slice(0, 120)
      : [c.topic, c.visitorPhone || c.visitorEmail].filter(Boolean).join(" · ") || "Tap to reply",
    url: `/admin/chat/${conversationId}`,
    // One notification per conversation, replaced as they type, rather than
    // a buzz for every line.
    tag: `chat-${conversationId}`,
  });
}
