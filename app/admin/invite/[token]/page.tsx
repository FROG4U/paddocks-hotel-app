import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { GRANTABLE, parsePerms } from "@/lib/perms";
import InviteForm from "./InviteForm";

export const dynamic = "force-dynamic";
export const metadata = { title: "Set up your admin account", robots: { index: false, follow: false } };

export default async function InvitePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const invite = await prisma.adminInvite.findUnique({ where: { token } });
  const settings = await prisma.siteSettings.findUnique({ where: { id: 1 }, select: { siteName: true } });
  const siteName = settings?.siteName || "The Paddocks Hotel";

  const dead =
    !invite ? "This invitation link is not recognised."
    : invite.acceptedAt ? "This invitation has already been used."
    : invite.expiresAt < new Date() ? "This invitation has expired."
    : null;

  return (
    <div className="min-h-screen flex items-center justify-center bg-navy px-4 py-10">
      <div className="bg-white rounded-xl shadow-2xl w-full max-w-md p-8">
        <h1 className="font-display text-2xl text-navy text-center">{siteName}</h1>

        {dead ? (
          <>
            <p className="text-center text-sm text-ink/60 mb-6">Admin panel</p>
            <p className="rounded-md bg-red-50 border border-red-200 text-red-800 text-sm px-4 py-3">
              {dead} Please ask the hotel to send you a new one.
            </p>
            <Link href="/admin/login"
              className="block text-center text-sm text-navy underline mt-5 hover:no-underline">
              Go to the sign-in page
            </Link>
          </>
        ) : (
          <>
            <p className="text-center text-sm text-ink/60">
              {invite!.invitedBy ? `${invite!.invitedBy} has invited you` : "You have been invited"} to the admin panel
            </p>
            <p className="text-center text-sm text-ink/60 mt-1 mb-5">
              Signing in as <strong className="text-navy">{invite!.email}</strong>
            </p>

            {invite!.role === "owner" ? (
              <p className="rounded-md bg-cream/60 border border-black/10 text-sm text-ink/75 px-4 py-3">
                You will have full access to everything, including managing the team.
              </p>
            ) : (
              <div className="rounded-md bg-cream/60 border border-black/10 px-4 py-3">
                <p className="text-xs font-semibold uppercase tracking-wide text-ink/50 mb-1.5">
                  You will be able to see
                </p>
                <ul className="text-sm text-ink/75 space-y-0.5">
                  {parsePerms(invite!.permsJson)
                    .map((k) => GRANTABLE.find((i) => i.key === k)?.label)
                    .filter(Boolean)
                    .map((label) => <li key={label}>{label}</li>)}
                </ul>
              </div>
            )}

            <InviteForm token={token} />
          </>
        )}
      </div>
    </div>
  );
}
