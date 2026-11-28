import "server-only";
import { prisma } from "./prisma";
import { scoreMessage } from "./spam";

/**
 * Put the messages already in the inbox through the spam check.
 *
 * Messages that arrived before there was a spam check have never been looked
 * at. Rather than make anybody go through them by hand, they are checked the
 * first time the inbox is opened and the rubbish is moved to Spam. Each
 * message is only ever checked once, so a decision the hotel makes afterwards
 * is never overridden.
 *
 * Nothing is deleted here. Emptying the Spam folder is always a deliberate
 * press by a person.
 */
/**
 * The same address writing in under a string of different names.
 *
 * This is what the hotel's actual spam looks like: one sender, a new made up
 * name every time. No real guest does it, and it catches pitches that are
 * otherwise politely worded and carry no link at all.
 */
export async function repeatSenderReason(email: string, name: string) {
  const addr = (email || "").trim().toLowerCase();
  if (!addr) return "";

  const others = await prisma.message.findMany({
    where: { email: { equals: addr } },
    select: { name: true },
    take: 60,
  });

  const names = new Set(
    others.map((o) => (o.name || "").trim().toLowerCase()).filter(Boolean),
  );
  names.add((name || "").trim().toLowerCase());
  names.delete("");

  return names.size >= 3
    ? `one address writing under ${names.size} different names`
    : "";
}

export async function sweepUnscored() {
  const pending = await prisma.message.findMany({
    where: { scoredAt: null },
    select: { id: true, name: true, email: true, phone: true, subject: true, body: true },
    take: 2000,
  });
  if (!pending.length) return 0;

  const now = new Date();
  let filed = 0;

  for (const m of pending) {
    const verdict = scoreMessage(m);
    const repeat = verdict.spam ? "" : await repeatSenderReason(m.email, m.name);
    const spam = verdict.spam || !!repeat;
    const reason = [verdict.reason, repeat].filter(Boolean).join(", ");

    await prisma.message.update({
      where: { id: m.id },
      data: spam
        ? { spam: true, read: true, spamReason: reason, scoredAt: now }
        : { scoredAt: now },
    });
    if (spam) filed++;
  }
  return filed;
}
