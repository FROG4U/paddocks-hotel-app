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
    await prisma.message.update({
      where: { id: m.id },
      data: verdict.spam
        ? { spam: true, read: true, spamReason: verdict.reason, scoredAt: now }
        : { scoredAt: now },
    });
    if (verdict.spam) filed++;
  }
  return filed;
}
