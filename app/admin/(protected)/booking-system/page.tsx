import Link from "next/link";
import { getSettings } from "@/lib/data";
import { saveBookingModeAction } from "@/lib/booking-actions";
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
