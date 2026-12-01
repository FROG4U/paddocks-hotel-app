import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { formatDate, money } from "@/lib/booking";
import { approveBookingAction, cancelBookingAction, changeBookingAction, declineBookingAction, sendReviewNowAction } from "@/lib/booking-actions";
import { Card, ErrorBanner, SavedBanner } from "@/components/admin/fields";
import DamagePanel from "@/components/admin/DamagePanel";
import { currentAdmin } from "@/lib/auth";

export const dynamic = "force-dynamic";

const STATUS: Record<string, { label: string; cls: string }> = {
  confirmed: { label: "Confirmed", cls: "bg-green-100 text-green-800" },
  awaiting_approval: { label: "Waiting for your approval", cls: "bg-gold/30 text-navy" },
  declined: { label: "Declined", cls: "bg-red-100 text-red-800" },
  pending: { label: "Waiting for payment", cls: "bg-amber-100 text-amber-900" },
  expired: { label: "Payment not completed", cls: "bg-black/5 text-ink/60" },
  cancelled: { label: "Cancelled", cls: "bg-red-100 text-red-800" },
};

export default async function BookingDetail({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ saved?: string; cancelled?: string; error?: string; approved?: string; declined?: string; reviewsent?: string; changed?: string; dmgsaved?: string }>;
}) {
  const [{ id }, { saved, cancelled, error, approved, declined, reviewsent, changed, dmgsaved }] = await Promise.all([params, searchParams]);
  const b = await prisma.booking.findUnique({ where: { id }, include: { room: true, unit: true } });
  if (!b) notFound();

  const nights: { date: string; price: number; base: number; rule: string }[] =
    (() => { try { return JSON.parse(b.breakdownJson); } catch { return []; } })();
  const status = STATUS[b.status] ?? { label: b.status, cls: "bg-black/5" };
  const refundable = b.total - b.refundedAmount;
  const rooms = await prisma.room.findMany({
    where: { bookable: true, basePrice: { gt: 0 } },
    orderBy: { order: "asc" },
    select: { id: true, name: true, basePrice: true },
  });
  const [damageClaims, settings, admin] = await Promise.all([
    prisma.damageClaim.findMany({
      where: { bookingId: id },
      include: { lines: { orderBy: { createdAt: "asc" } } },
      orderBy: { createdAt: "desc" },
    }),
    prisma.siteSettings.findUnique({
      where: { id: 1 },
      select: { damageCardOnFile: true, damageNoticeDays: true },
    }),
    currentAdmin(),
  ]);
  // Damage is something you deal with after a stay, so the panel only shows
  // on a booking that actually went ahead, or one that already has a claim.
  const showDamage = b.status === "confirmed" || damageClaims.length > 0;

  return (
    <div>
      <Link href="/admin/bookings" className="text-sm text-ink/50 hover:text-navy">&larr; All bookings</Link>
      <div className="flex flex-wrap items-center gap-3 mt-2 mb-6">
        <h1 className="font-display text-[26px] sm:text-3xl text-navy">{b.guestName}</h1>
        <span className={`text-xs font-semibold rounded px-2 py-1 ${status.cls}`}>{status.label}</span>
      </div>
      <SavedBanner show={saved === "1"} text="Booking saved." />
      <SavedBanner show={approved === "1"} text="Approved. The card has been charged and the guest has been emailed." />
      <SavedBanner show={declined === "1"} text="Declined. The hold on their card has been released and the guest has been told." />
      <SavedBanner show={reviewsent === "1"} text="Review request sent." />
      <SavedBanner show={!!changed} text={changed || ""} />
      <SavedBanner show={!!dmgsaved} text={dmgsaved || ""} />
      <SavedBanner show={cancelled === "1"} text={b.refundedAmount ? `Cancelled and ${money(b.refundedAmount)} refunded.` : "Booking cancelled."} />
      <ErrorBanner message={error} />

      <Card title={`Booking ${b.reference}`}>
        <dl className="grid sm:grid-cols-2 gap-x-8 gap-y-3 text-sm">
          <Item k="Room" v={`${b.room.name}${b.unit ? ` (${b.unit.name})` : ""}`} />
          <Item k="Booked" v={`${b.createdAt.toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/London" })}, ${b.source === "phone" ? "by phone" : "online"}`} />
          <Item k="Arrive" v={formatDate(b.checkIn)} />
          <Item k="Leave" v={formatDate(b.checkOut)} />
          <Item k="Guests" v={`${b.adults} adult${b.adults === 1 ? "" : "s"}${b.children ? `, ${b.children} child${b.children === 1 ? "" : "ren"}` : ""}`} />
          <Item k="Meals" v={b.mealPlanName} />
          <Item k="Email" v={b.guestEmail ? <a href={`mailto:${b.guestEmail}`} className="underline">{b.guestEmail}</a> : "-"} />
          <Item k="Phone" v={b.guestPhone ? <a href={`tel:${b.guestPhone.replace(/\s/g, "")}`} className="underline">{b.guestPhone}</a> : "-"} />
          <Item k="Address" v={
            [b.guestAddress1, b.guestAddress2, b.guestTown, b.guestPostcode, b.guestCountry]
              .map((l) => l.trim()).filter(Boolean).length === 0
              ? "-"
              : (
                <span className="not-italic">
                  {[b.guestAddress1, b.guestAddress2, b.guestTown, b.guestPostcode, b.guestCountry]
                    .map((l) => l.trim()).filter(Boolean)
                    .map((l, i) => <span key={i} className="block">{l}</span>)}
                </span>
              )
          } />
        </dl>
        <dl className="grid sm:grid-cols-2 gap-x-8 gap-y-3 text-sm">
          <Item k="Accepted terms" v={b.termsAcceptedAt
            ? b.termsAcceptedAt.toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/London" })
            : "Not recorded"} />
          <Item k="Marketing emails" v={b.marketingOptIn ? "Opted in" : "Not opted in"} />
        </dl>
        {b.notes && (
          <div className="text-sm bg-cream/60 rounded-md p-3">
            <p className="text-xs uppercase text-ink/50 mb-1">Guest&rsquo;s note</p>
            <p className="whitespace-pre-line">{b.notes}</p>
          </div>
        )}
      </Card>

      <Card title="Price">
        <div className="text-sm space-y-1.5">
          {nights.map((n) => (
            <div key={n.date} className="flex justify-between">
              <span className="text-ink/70">{formatDate(n.date, { weekday: "short", day: "numeric", month: "short" })}{n.rule ? ` · ${n.rule}` : ""}</span>
              <span>{n.price < n.base && <s className="text-ink/40 mr-2">{money(n.base)}</s>}{money(n.price)}</span>
            </div>
          ))}
          {b.mealTotal > 0 && <div className="flex justify-between"><span className="text-ink/70">{b.mealPlanName}</span><span>{money(b.mealTotal)}</span></div>}
          {b.promoDiscount > 0 && <div className="flex justify-between text-green-700"><span>Code {b.promoCode}</span><span>-{money(b.promoDiscount)}</span></div>}
          {b.giftCredit > 0 && <div className="flex justify-between text-green-700"><span>Gift card {b.giftCardCode}</span><span>-{money(b.giftCredit)}</span></div>}
          <div className="flex justify-between border-t border-black/10 pt-2 font-semibold text-navy">
            <span>{b.giftCredit > 0 ? "Paid by card" : "Total"}</span><span>{money(b.total)}</span>
          </div>
          {b.refundedAmount > 0 && <div className="flex justify-between text-accent"><span>Refunded</span><span>-{money(b.refundedAmount)}</span></div>}
          {b.stripePaymentId && (
            <p className="text-xs text-ink/50 pt-2">
              Stripe payment <a href={`https://dashboard.stripe.com/payments/${b.stripePaymentId}`} target="_blank" className="underline">{b.stripePaymentId}</a>
            </p>
          )}
        </div>
      </Card>

      {showDamage && (
        <DamagePanel
          booking={b}
          claims={damageClaims}
          noticeDays={settings?.damageNoticeDays ?? 3}
          isOwner={admin?.role === "owner"}
          cardOnFileOn={!!settings?.damageCardOnFile}
        />
      )}

      {b.status === "awaiting_approval" && (
        <Card title="This booking needs your decision">
          <p className="text-sm text-ink/70 -mt-2">
            {b.total > 0
              ? `${money(b.total)} is held on the guest's card but has not been taken. Approving charges it and emails their confirmation. Declining releases the hold and sends an apology.`
              : "There is nothing to charge for this booking. Approving confirms it and emails the guest. Declining sends them an apology."}
          </p>
          <div className="flex flex-wrap gap-3 items-start">
            <form action={approveBookingAction}>
              <input type="hidden" name="id" value={b.id} />
              <button className="bg-green-700 text-white font-semibold rounded-md px-6 py-3 hover:brightness-95">
                {b.total > 0 ? `Approve and charge ${money(b.total)}` : "Approve this booking"}
              </button>
            </form>
          </div>
          <form action={declineBookingAction} className="border-t border-black/10 pt-4 space-y-3">
            <input type="hidden" name="id" value={b.id} />
            <label className="block text-sm max-w-md">
              <span className="block text-ink/60 mb-1">Reason (optional, included in their email)</span>
              <input name="reason" placeholder="e.g. That room has just gone for those dates"
                className="border border-black/15 rounded-md px-3 py-2 w-full" />
            </label>
            <button className="border border-accent text-accent font-semibold rounded-md px-5 py-2.5 hover:bg-accent hover:text-white">
              {b.total > 0 ? "Decline and release the hold" : "Decline this booking"}
            </button>
          </form>
        </Card>
      )}

        {b.status !== "cancelled" && b.status !== "declined" && b.status !== "expired" && (
        <form action={changeBookingAction}>
          <input type="hidden" name="id" value={b.id} />
          <Card title="Change the dates or the room">
            <p className="text-sm text-ink/60 -mt-2">
              For when a guest rings to move their stay. The new price is worked out for you,
              and the room is checked before anything is saved.
            </p>

            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block text-sm">
                <span className="block font-medium text-navy mb-1">Arriving</span>
                <input type="date" name="checkIn" defaultValue={b.checkIn}
                  className="border border-black/15 rounded-md px-3 py-2 w-full" />
              </label>
              <label className="block text-sm">
                <span className="block font-medium text-navy mb-1">Leaving</span>
                <input type="date" name="checkOut" defaultValue={b.checkOut}
                  className="border border-black/15 rounded-md px-3 py-2 w-full" />
              </label>
            </div>

            <label className="block text-sm">
              <span className="block font-medium text-navy mb-1">Room</span>
              <select name="roomId" defaultValue={b.roomId}
                className="border border-black/15 rounded-md px-3 py-2 w-full bg-white">
                {rooms.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name} ({money(r.basePrice)} a night)
                  </option>
                ))}
              </select>
              <span className="block text-xs text-ink/50 mt-1">
                They stay in {b.unit?.name || "their room"} unless it is taken on the new dates,
                in which case another free one is picked.
              </span>
            </label>

            <p className="text-xs text-ink/50">
              This does not charge or refund the card. If the new price differs you will be told
              by how much, to settle with the guest however suits.
            </p>

            <button className="bg-navy text-white font-semibold rounded-md px-5 py-2.5 hover:bg-navy/90">
              Save the change
            </button>
          </Card>
        </form>
      )}

      {b.status === "confirmed" && (
        <form action={cancelBookingAction}>
          <input type="hidden" name="id" value={b.id} />
          <Card title="Cancel this booking">
            <p className="text-sm text-ink/60 -mt-2">Cancelling frees the room on the website and on connected calendars.</p>
            {b.stripePaymentId && refundable > 0 ? (
              <div className="space-y-3 text-sm">
                <label className="flex items-center gap-2 text-navy">
                  <input type="checkbox" name="refund" defaultChecked className="w-4 h-4 accent-[var(--navy)]" />
                  Refund the guest&rsquo;s card through Stripe
                </label>
                <label className="block max-w-xs">
                  <span className="block text-ink/60 mb-1">Amount to refund (£)</span>
                  <input name="refundAmount" inputMode="decimal" defaultValue={(refundable / 100).toString()}
                    className="border border-black/15 rounded-md px-3 py-2 w-full" />
                  <span className="block text-xs text-ink/50 mt-1">Lower this for a part refund.</span>
                </label>
              </div>
            ) : (
              <p className="text-sm text-ink/60">This booking was not paid online, so there is nothing to refund here.</p>
            )}
            <label className="flex items-center gap-2 text-sm text-ink/70">
              <input type="checkbox" name="silent" className="w-4 h-4 accent-[var(--navy)]" />
              Do not email the guest (I will tell them myself)
            </label>
            <button className="bg-accent text-white font-semibold rounded-md px-5 py-2.5 hover:brightness-95">Cancel booking</button>
          </Card>
        </form>
      )}
    </div>
  );
}

function Item({ k, v }: { k: string; v: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs uppercase text-ink/50">{k}</dt>
      <dd className="text-navy">{v}</dd>
    </div>
  );
}
