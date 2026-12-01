import { NextRequest, NextResponse } from "next/server";
import { sendDueReviewEmails } from "@/lib/review-emails";
import { sendDueGiftCards } from "@/lib/gift-card-flow";
import { chargeDueClaims } from "@/lib/damage";

export const dynamic = "force-dynamic";

/**
 * The daily jobs: review emails that have come due, gift cards bought for a
 * date in the future, and damage claims whose notice period has run out.
 *
 * Both also happen whenever an admin page is opened, but that is not good
 * enough on its own. A gift card bought for someone's birthday has to go out
 * on the morning of their birthday whether or not anyone at the hotel has
 * opened a laptop yet.
 *
 * In Plesk, Scheduled Tasks, fetch this once a day:
 *
 *   https://paddockshotel.com/api/cron/reviews?key=YOUR_KEY
 *
 * where YOUR_KEY matches the CRON_KEY environment variable. Without a
 * CRON_KEY set the address does nothing, so it cannot be abused.
 */
export async function GET(req: NextRequest) {
  const { loadSecrets } = await import("@/lib/secrets");
  loadSecrets();
  const key = process.env.CRON_KEY;
  if (!key) return NextResponse.json({ error: "No CRON_KEY is set." }, { status: 503 });
  if (req.nextUrl.searchParams.get("key") !== key) {
    return NextResponse.json({ error: "Not allowed" }, { status: 403 });
  }

  const reviews = await sendDueReviewEmails(true);
  // Never let a failure in one stop the other.
  const gifts = await sendDueGiftCards().then(() => "ok").catch(() => "failed");
  // Damage claims the guest was told about and did not query.
  const damage = await chargeDueClaims().catch(() => ({ due: 0, results: [], error: "failed" }));

  return NextResponse.json({ reviews, giftCards: gifts, damage });
}
