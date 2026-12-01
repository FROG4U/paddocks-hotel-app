import { formatDate, money } from "@/lib/booking";
import { cardExpired, cardLabel, hasCardOnFile } from "@/lib/damage";
import {
  addDamageLineAction, cancelDamageClaimAction, chargeDamageClaimAction,
  notifyDamageClaimAction, payLinkDamageClaimAction, queryDamageClaimAction,
  removeDamageLineAction, resendDamageNoticeAction,
} from "@/lib/damage-actions";
import { Card } from "./fields";

/**
 * The damage panel on a booking.
 *
 * Nothing here charges a card without the guest having been emailed an
 * itemised breakdown first, and only the owner account can take the money.
 * Both of those are also enforced in the actions, because hiding a button
 * is not a rule.
 */

type Line = { id: string; description: string; amount: number; photoUrl: string };
type Claim = {
  id: string; reference: string; status: string; total: number;
  notifiedAt: Date | null; dueAt: Date | null; chargedAt: Date | null;
  cancelledAt: Date | null; queriedAt: Date | null;
  stripePaymentId: string; payLinkUrl: string; lastError: string;
  raisedBy: string; chargedBy: string; cancelledBy: string; cancelReason: string;
  createdAt: Date; lines: Line[];
};
type Booking = {
  id: string; reference: string; status: string; checkOut: string;
  guestEmail: string;
  stripeCustomerId: string; stripePaymentMethodId: string;
  cardBrand: string; cardLast4: string;
  cardExpMonth: number; cardExpYear: number; cardSavedAt: Date | null;
};

const STATUS: Record<string, { label: string; cls: string }> = {
  draft: { label: "Being put together", cls: "bg-black/5 text-ink/70" },
  notified: { label: "Guest told, waiting", cls: "bg-amber-100 text-amber-900" },
  queried: { label: "Queried by the guest", cls: "bg-gold/30 text-navy" },
  awaiting_payment: { label: "Payment request sent", cls: "bg-amber-100 text-amber-900" },
  charged: { label: "Paid", cls: "bg-green-100 text-green-800" },
  paid: { label: "Paid", cls: "bg-green-100 text-green-800" },
  cancelled: { label: "Dropped", cls: "bg-black/5 text-ink/50" },
};

const when = (d: Date) =>
  d.toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/London" });
const onDay = (d: Date) =>
  d.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });

const btn = "font-semibold rounded-md px-4 py-2.5 text-sm";

export default function DamagePanel({ booking, claims, noticeDays, isOwner, cardOnFileOn }: {
  booking: Booking;
  claims: Claim[];
  noticeDays: number;
  isOwner: boolean;
  cardOnFileOn: boolean;
}) {
  const draft = claims.find((c) => c.status === "draft");
  const others = claims.filter((c) => c.status !== "draft");
  const card = hasCardOnFile(booking);
  const expired = card && cardExpired(booking);
  const stayOver = booking.checkOut <= new Date().toISOString().slice(0, 10);

  return (
    <div id="damage">
      <Card title="Damage, breakages and extra cleaning">
        {/* What we can and cannot do with this guest's card. */}
        <div className="text-sm bg-cream/60 rounded-md p-3">
          {card ? (
            <p className={expired ? "text-amber-900" : "text-navy"}>
              <strong>{cardLabel(booking)}</strong> is on file
              {booking.cardSavedAt ? `, kept since ${formatDate(booking.cardSavedAt.toISOString().slice(0, 10))}` : ""}.
              {expired
                ? " That card has now expired, so a charge will be refused. Use a payment request instead."
                : " It can be charged for damage once the guest has been sent the breakdown."}
            </p>
          ) : (
            <p className="text-ink/70">
              <strong>No card on file for this booking.</strong>{" "}
              {cardOnFileOn
                ? "It was taken before cards were kept, or booked by phone. You can still itemise the damage and email the guest a secure payment request."
                : "Keeping cards is switched off, so you can itemise the damage and email the guest a secure payment request to pay themselves."}
            </p>
          )}
        </div>

        {!stayOver && (
          <p className="text-xs text-amber-900 bg-amber-50 rounded-md px-3 py-2">
            This stay has not finished yet. You can still raise a claim, but the guest will be
            emailed about it straight away.
          </p>
        )}

        {/* The claim being built. */}
        {draft && <ClaimBlock claim={draft} booking={booking} isOwner={isOwner} card={card} noticeDays={noticeDays} />}

        {/* Add an item. Always available: a second claim can follow a first. */}
        {(!draft || draft.status === "draft") && (
          <form action={addDamageLineAction} className="border-t border-black/10 pt-4 space-y-3">
            <input type="hidden" name="bookingId" value={booking.id} />
            <p className="text-sm font-semibold text-navy">
              {draft ? "Add another item" : "Add the first item"}
            </p>
            <div className="grid gap-3 sm:grid-cols-[1fr_140px]">
              <label className="block text-sm">
                <span className="block text-ink/60 mb-1">What is damaged, broken or missing</span>
                <input name="description" required maxLength={200}
                  placeholder="e.g. Cigarette burn in the bedside rug, replacement needed"
                  className="border border-black/15 rounded-md px-3 py-2 w-full" />
              </label>
              <label className="block text-sm">
                <span className="block text-ink/60 mb-1">What it costs (£)</span>
                <input name="amount" required inputMode="decimal" placeholder="45.00"
                  className="border border-black/15 rounded-md px-3 py-2 w-full" />
              </label>
            </div>
            <label className="block text-sm">
              <span className="block text-ink/60 mb-1">Photo (strongly recommended)</span>
              <input type="file" name="photo" accept="image/*" capture="environment"
                className="block w-full text-sm" />
              <span className="block text-xs text-ink/50 mt-1">
                If the guest disputes the charge with their bank, the photo is what settles it.
                You can take one with your phone here.
              </span>
            </label>
            <button className={`${btn} bg-navy text-white hover:bg-navy/90`}>Add this item</button>
          </form>
        )}

        {draft && draft.lines.length > 0 && (
          <p className="text-xs text-ink/50">
            Nothing has been sent to the guest and nothing has been charged yet.
          </p>
        )}
      </Card>

      {others.map((c) => (
        <ClaimBlock key={c.id} claim={c} booking={booking} isOwner={isOwner} card={card} noticeDays={noticeDays} standalone />
      ))}
    </div>
  );
}

function ClaimBlock({ claim, booking, isOwner, card, noticeDays, standalone }: {
  claim: Claim; booking: Booking; isOwner: boolean; card: boolean;
  noticeDays: number; standalone?: boolean;
}) {
  const st = STATUS[claim.status] ?? { label: claim.status, cls: "bg-black/5" };
  const settled = claim.status === "charged" || claim.status === "paid";
  const dead = settled || claim.status === "cancelled";
  const body = (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-semibold text-navy">{claim.reference}</span>
        <span className={`text-xs font-semibold rounded px-2 py-1 ${st.cls}`}>{st.label}</span>
        <span className="ml-auto font-semibold text-navy">{money(claim.total)}</span>
      </div>

      {/* The lines themselves. */}
      {claim.lines.length === 0 ? (
        <p className="text-sm text-ink/50">No items yet.</p>
      ) : (
        <ul className="text-sm divide-y divide-black/5">
          {claim.lines.map((l) => (
            <li key={l.id} className="py-2 flex items-start gap-3">
              {l.photoUrl && (
                <a href={l.photoUrl} target="_blank" className="flex-none">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={l.photoUrl} alt="" className="w-14 h-14 object-cover rounded border border-black/10" />
                </a>
              )}
              <span className="flex-1">{l.description}</span>
              <span className="flex-none">{money(l.amount)}</span>
              {claim.status === "draft" && (
                <form action={removeDamageLineAction} className="flex-none">
                  <input type="hidden" name="bookingId" value={booking.id} />
                  <input type="hidden" name="lineId" value={l.id} />
                  <button className="text-accent text-lg leading-none px-1" aria-label="Remove this item"
                    title="Remove this item">&times;</button>
                </form>
              )}
            </li>
          ))}
        </ul>
      )}

      {/* Where it has got to. */}
      <div className="text-xs text-ink/50 space-y-0.5">
        {claim.raisedBy && <p>Raised by {claim.raisedBy} on {when(claim.createdAt)}.</p>}
        {claim.notifiedAt && <p>Breakdown emailed to the guest on {when(claim.notifiedAt)}.</p>}
        {claim.status === "notified" && claim.dueAt && (
          <p className="text-amber-900">
            The card will be charged automatically on {onDay(claim.dueAt)} unless the guest queries it.
          </p>
        )}
        {claim.queriedAt && <p className="text-amber-900">Queried on {when(claim.queriedAt)}, so nothing will be taken automatically.</p>}
        {claim.chargedAt && (
          <p className="text-green-800">
            {claim.status === "paid" ? "Paid by the guest" : "Charged"} on {when(claim.chargedAt)}
            {claim.chargedBy ? ` by ${claim.chargedBy}` : ""}.
          </p>
        )}
        {claim.cancelledAt && (
          <p>Dropped on {when(claim.cancelledAt)}{claim.cancelledBy ? ` by ${claim.cancelledBy}` : ""}
            {claim.cancelReason ? `: ${claim.cancelReason}` : "."}</p>
        )}
        {claim.stripePaymentId && (
          <p>
            Stripe payment{" "}
            <a href={`https://dashboard.stripe.com/payments/${claim.stripePaymentId}`}
              target="_blank" className="underline">{claim.stripePaymentId}</a>
          </p>
        )}
        {claim.lastError && !settled && <p className="text-accent">Last attempt: {claim.lastError}</p>}
      </div>

      {claim.status === "awaiting_payment" && claim.payLinkUrl && (
        <p className="text-xs break-all bg-cream/60 rounded-md p-2">
          Payment page sent to the guest:{" "}
          <a href={claim.payLinkUrl} target="_blank" className="underline">{claim.payLinkUrl}</a>
        </p>
      )}

      {/* What can be done next. */}
      {!dead && claim.total > 0 && (
        <div className="border-t border-black/10 pt-3 space-y-3">
          {claim.status === "draft" && (
            <form action={notifyDamageClaimAction} className="space-y-3">
              <input type="hidden" name="bookingId" value={booking.id} />
              <input type="hidden" name="claimId" value={claim.id} />
              <label className="block text-sm">
                <span className="block text-ink/60 mb-1">A line of your own at the top of their email (optional)</span>
                <textarea name="noteToGuest" rows={2} maxLength={600}
                  placeholder="e.g. Thank you for staying with us. I am sorry to have to raise this."
                  className="border border-black/15 rounded-md px-3 py-2 w-full" />
              </label>
              <button className={`${btn} bg-navy text-white hover:bg-navy/90`}>
                Email the guest this breakdown
              </button>
              <p className="text-xs text-ink/50">
                They get the itemised list and the photos, and {noticeDays} day{noticeDays === 1 ? "" : "s"} to
                query it. Nothing is taken from the card until then.
              </p>
            </form>
          )}

          {(claim.status === "notified" || claim.status === "queried") && (
            <div className="flex flex-wrap gap-2 items-start">
              {card ? (
                isOwner ? (
                  <form action={chargeDamageClaimAction}>
                    <input type="hidden" name="bookingId" value={booking.id} />
                    <input type="hidden" name="claimId" value={claim.id} />
                    <button className={`${btn} bg-green-700 text-white hover:brightness-95`}>
                      Charge {money(claim.total)} now
                    </button>
                  </form>
                ) : (
                  <p className="text-xs text-ink/50 bg-cream/60 rounded-md px-3 py-2">
                    Only the owner account can charge a card.
                  </p>
                )
              ) : null}
              <form action={payLinkDamageClaimAction}>
                <input type="hidden" name="bookingId" value={booking.id} />
                <input type="hidden" name="claimId" value={claim.id} />
                <button className={`${btn} border border-navy text-navy hover:bg-navy hover:text-white`}>
                  Email a payment request instead
                </button>
              </form>
              {claim.status === "notified" && (
                <form action={queryDamageClaimAction}>
                  <input type="hidden" name="bookingId" value={booking.id} />
                  <input type="hidden" name="claimId" value={claim.id} />
                  <button className={`${btn} border border-black/15 text-ink/70 hover:border-navy`}>
                    The guest has queried it
                  </button>
                </form>
              )}
              <form action={resendDamageNoticeAction}>
                <input type="hidden" name="bookingId" value={booking.id} />
                <input type="hidden" name="claimId" value={claim.id} />
                <button className={`${btn} border border-black/15 text-ink/70 hover:border-navy`}>
                  Send the breakdown again
                </button>
              </form>
            </div>
          )}

          {claim.status === "awaiting_payment" && (
            <div className="flex flex-wrap gap-2 items-start">
              {card && isOwner && (
                <form action={chargeDamageClaimAction}>
                  <input type="hidden" name="bookingId" value={booking.id} />
                  <input type="hidden" name="claimId" value={claim.id} />
                  <button className={`${btn} bg-green-700 text-white hover:brightness-95`}>
                    Try the card on file again
                  </button>
                </form>
              )}
              <form action={payLinkDamageClaimAction}>
                <input type="hidden" name="bookingId" value={booking.id} />
                <input type="hidden" name="claimId" value={claim.id} />
                <button className={`${btn} border border-navy text-navy hover:bg-navy hover:text-white`}>
                  Send the payment request again
                </button>
              </form>
            </div>
          )}

          {claim.status === "draft" && (
            <form action={payLinkDamageClaimAction} className="text-sm">
              <input type="hidden" name="bookingId" value={booking.id} />
              <input type="hidden" name="claimId" value={claim.id} />
              <button className="underline text-ink/60 hover:text-navy">
                Or email a payment request for the guest to pay themselves
              </button>
            </form>
          )}

          <form action={cancelDamageClaimAction} className="flex flex-wrap gap-2 items-end pt-1">
            <input type="hidden" name="bookingId" value={booking.id} />
            <input type="hidden" name="claimId" value={claim.id} />
            <label className="block text-sm flex-1 min-w-[180px]">
              <span className="block text-ink/50 text-xs mb-1">Reason for dropping it (optional)</span>
              <input name="reason" maxLength={200} placeholder="e.g. It turned out to be already broken"
                className="border border-black/15 rounded-md px-3 py-2 w-full" />
            </label>
            <button className="text-sm text-accent underline hover:no-underline pb-2.5">
              Drop this claim
            </button>
          </form>
        </div>
      )}
    </>
  );

  if (!standalone) return <div className="space-y-3 border border-black/10 rounded-lg p-3">{body}</div>;
  return <Card title={`Claim ${claim.reference}`}>{body}</Card>;
}
