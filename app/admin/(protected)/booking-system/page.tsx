import Link from "next/link";
import { getSettings } from "@/lib/data";
import { saveBookingModeAction } from "@/lib/booking-actions";
import { saveDamageSettingsAction } from "@/lib/damage-actions";
import { Card, ErrorBanner, SavedBanner } from "@/components/admin/fields";

export const dynamic = "force-dynamic";

const input = "border border-black/15 rounded-md px-3 py-2 bg-white focus:outline-none focus:ring-2 focus:ring-navy w-full";

export default async function BookingSystemPage({ searchParams }:
  { searchParams: Promise<{ saved?: string; error?: string; tested?: string }> }) {
  const { saved, error, tested } = await searchParams;
  const s = await getSettings();

  return (
    <div>
      <h1 className="font-display text-[26px] sm:text-3xl text-navy mb-1">Booking System</h1>
      <p className="text-ink/60 mb-6">
        Where room bookings are taken. Only one system can be in use at a time, so the same room
        can never be sold twice.
      </p>
      <SavedBanner show={saved === "1"} text="Saved. The booking page is live with this now." />
      <ErrorBanner message={error} />


      <form action={saveBookingModeAction}>
        <Card title="How guests book">
          <div className="space-y-3">
            <Mode value="builtin" current={s.bookingMode}
              title="This website's own booking system"
              detail="The calendar, prices, meal plans and discount codes built into this site, with card payment by Stripe. Every booking comes to you to approve before any card is charged." />
            <Mode value="phone" current={s.bookingMode}
              title="No online booking"
              detail="The booking page simply asks guests to call or email." />
          </div>
        </Card>
      </form>

      <form action={saveDamageSettingsAction} id="damage">
        <Card title="Damage and breakages">
          <p className="text-sm text-ink/60 -mt-2">
            Keeps the guest&rsquo;s card securely with Stripe after they leave, so you can charge
            for damage from the booking itself. The hotel never sees or stores a card number.
            Guests are told about this on the booking page before they pay.
          </p>

          <label className="flex items-start gap-3 text-sm">
            <input type="checkbox" name="damageCardOnFile" defaultChecked={s.damageCardOnFile}
              className="w-4 h-4 mt-0.5 accent-[var(--navy)] flex-none" />
            <span>
              <span className="block font-semibold text-navy">Keep the card on file for damage</span>
              <span className="block text-xs text-ink/60 mt-0.5">
                Only applies to bookings made from now on. Nothing is held or taken during the
                stay: the card is simply there if you need it afterwards.
              </span>
            </span>
          </label>

          <label className="block text-sm max-w-xs">
            <span className="block font-medium text-navy mb-1">
              Days the guest has to query a claim
            </span>
            <input name="damageNoticeDays" type="number" min={1} max={30}
              defaultValue={s.damageNoticeDays} className={input} />
            <span className="block text-xs text-ink/50 mt-1">
              After this, the card is charged automatically unless the guest has come back to you.
              Three days is usual. Less than that is harder to defend if they dispute it. If you
              change this number, change the wording below to match, since the guest is told how
              long they have.
            </span>
          </label>

          <label className="block text-sm">
            <span className="block font-medium text-navy mb-1">What guests are told</span>
            <textarea name="damageTerms" rows={8} defaultValue={s.damageTerms}
              className={`${input} leading-relaxed`} />
            <span className="block text-xs text-ink/50 mt-1">
              One point per line. Shown on the booking page, inside the booking terms, and on the
              claim email. Keep it plain: the clearer it is, the harder it is to argue with.
            </span>
          </label>

          <button className="bg-navy text-white font-semibold rounded-md px-5 py-2.5 hover:bg-navy/90">
            Save
          </button>
        </Card>
      </form>

      <p className="text-xs text-ink/50">
        The header&rsquo;s Book button goes to{" "}
        <Link href="/admin/settings" className="underline">whatever you set in Contact &amp; Settings</Link>.
        Point it at <code className="bg-cream px-1 rounded">/book</code> so it always follows the
        choice you make here.
      </p>
    </div>
  );
}

function Mode({ value, current, title, detail }: {
  value: string; current: string; title: string; detail: string;
}) {
  const on = current === value;
  return (
    <label className={`block rounded-lg border-2 px-4 py-3 cursor-pointer transition ${
      on ? "border-navy bg-navy/5" : "border-black/10 hover:border-gold"}`}>
      <span className="flex items-start gap-3">
        <input type="radio" name="bookingMode" value={value} defaultChecked={on}
          className="w-4 h-4 mt-1 accent-[var(--navy)]" />
        <span>
          <span className="block font-semibold text-navy">{title}</span>
          <span className="block text-xs text-ink/60 mt-0.5">{detail}</span>
        </span>
      </span>
    </label>
  );
}
