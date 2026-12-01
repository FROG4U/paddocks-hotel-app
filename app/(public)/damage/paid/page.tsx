import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { getSettings } from "@/lib/data";
import { money } from "@/lib/booking";

export const dynamic = "force-dynamic";

export const metadata = { title: "Payment", robots: { index: false, follow: false } };

/**
 * Where a guest lands after paying a damage claim through the link we
 * emailed them. The claim itself is marked paid by the Stripe webhook, so
 * this page only has to say what happened.
 */
export default async function DamagePaidPage({ searchParams }: {
  searchParams: Promise<{ ref?: string; cancelled?: string }>;
}) {
  const { ref, cancelled } = await searchParams;
  const s = await getSettings();
  const claim = ref
    ? await prisma.damageClaim.findUnique({ where: { reference: ref } })
    : null;

  const paid = claim && (claim.status === "paid" || claim.status === "charged");

  return (
    <section className="py-20">
      <div className="max-w-xl mx-auto px-5 text-center">
        {cancelled ? (
          <>
            <h1 className="font-display text-3xl text-navy mb-4">Nothing has been paid</h1>
            <p className="text-ink/70">
              You closed the payment page, so nothing has been taken. The link in your email still
              works if you would like to come back to it.
            </p>
            <p className="text-ink/70 mt-4">
              If you think the charge is wrong, please ring us on {s.phone} and we will look into it.
            </p>
          </>
        ) : (
          <>
            <h1 className="font-display text-3xl text-navy mb-4">Thank you</h1>
            <p className="text-ink/70">
              {paid
                ? `Your payment of ${money(claim!.total)} has gone through and the matter is closed. A receipt is on its way to you by email.`
                : "Your payment has gone through. A receipt is on its way to you by email."}
            </p>
            {claim && <p className="text-sm text-ink/50 mt-3">Reference {claim.reference}</p>}
          </>
        )}
        <p className="mt-8">
          <Link href="/" className="btn-brand inline-block">Back to the website</Link>
        </p>
      </div>
    </section>
  );
}
