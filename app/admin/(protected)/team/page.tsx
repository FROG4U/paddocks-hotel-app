import { prisma } from "@/lib/prisma";
import { currentAdmin } from "@/lib/auth";
import { emailConfigured } from "@/lib/email";
import { GRANTABLE_GROUPS, parsePerms, permSummary } from "@/lib/perms";
import {
  inviteTeamAction, updateMemberAction, removeMemberAction,
  resendInviteAction, revokeInviteAction, inviteUrl,
} from "@/lib/team-actions";
import { Card, SavedBanner, ErrorBanner, Text } from "@/components/admin/fields";
import PermPicker from "@/components/admin/PermPicker";
import CopyLink from "@/components/admin/CopyLink";

export const dynamic = "force-dynamic";

function when(d: Date) {
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

export default async function TeamPage({
  searchParams,
}: {
  searchParams: Promise<{ ok?: string; error?: string; show?: string }>;
}) {
  const sp = await searchParams;
  const me = await currentAdmin();
  const [admins, invites] = await Promise.all([
    prisma.admin.findMany({ orderBy: [{ role: "asc" }, { createdAt: "asc" }] }),
    prisma.adminInvite.findMany({ where: { acceptedAt: null }, orderBy: { createdAt: "desc" } }),
  ]);
  const links = Object.fromEntries(
    await Promise.all(invites.map(async (i) => [i.id, await inviteUrl(i.token)] as const))
  );
  const canEmail = emailConfigured();

  return (
    <>
      <h1 className="font-display text-[26px] sm:text-3xl text-navy mb-1">Team</h1>
      <p className="text-ink/60 mb-6">
        Invite the people who help run the hotel and tick only the parts of the admin panel they need.
        Changes apply the moment you save, even if they are already signed in.
      </p>

      <SavedBanner show={!!sp.ok} text={sp.ok} />
      <ErrorBanner message={sp.error} />

      {!canEmail && (
        <div className="mb-6 rounded-md bg-amber-100 border border-amber-300 text-amber-900 text-sm px-4 py-3">
          Email is not set up yet, so invitations cannot be sent automatically. You can still invite
          someone: the link appears here and you can send it to them yourself by text or WhatsApp.
        </div>
      )}

      {/* ── Invite ── */}
      <Card title="Invite someone">
        <form action={inviteTeamAction} className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <Text label="Their name" name="name" placeholder="e.g. Sarah" />
            <Text label="Their email address" name="email" required placeholder="name@example.com"
              hint="They choose their own password, so you never have to handle it." />
          </div>

          <div>
            <p className="text-sm font-medium text-navy mb-2">What should they be able to see?</p>
            <PermPicker groups={GRANTABLE_GROUPS} selected={["messages", "chat"]} role="member" idPrefix="new" />
          </div>

          <button type="submit"
            className="bg-navy text-white font-semibold rounded-md px-6 py-2.5 hover:bg-navy/90">
            {canEmail ? "Send invitation" : "Create invitation link"}
          </button>
        </form>
      </Card>

      {/* ── Waiting to be accepted ── */}
      {invites.length > 0 && (
        <Card title={`Waiting to be accepted (${invites.length})`}>
          <ul className="divide-y divide-black/10 -my-2">
            {invites.map((i) => {
              const expired = i.expiresAt < new Date();
              return (
                <li key={i.id} className="py-3.5">
                  <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                    <span className="font-medium text-navy">{i.name || i.email}</span>
                    {i.name && <span className="text-sm text-ink/55">{i.email}</span>}
                    <span className={`text-[11px] font-semibold uppercase tracking-wide rounded px-1.5 py-0.5 ${
                      expired ? "bg-red-100 text-red-700" : "bg-amber-100 text-amber-800"
                    }`}>
                      {expired ? "Link expired" : "Invited"}
                    </span>
                    <span className="text-xs text-ink/45 ml-auto">
                      {i.role === "owner" ? "Owner" : permSummary({ role: i.role, perms: parsePerms(i.permsJson) })}
                      {" · "}sent {when(i.createdAt)}
                    </span>
                  </div>

                  <div className="mt-2.5">
                    <CopyLink url={links[i.id]} />
                  </div>

                  <div className="mt-2 flex gap-2">
                    <form action={resendInviteAction}>
                      <input type="hidden" name="id" value={i.id} />
                      <button className="text-xs font-semibold border border-navy/25 text-navy rounded px-3 py-1.5 hover:bg-navy/5">
                        {expired ? "Send a new link" : "Send again"}
                      </button>
                    </form>
                    <form action={revokeInviteAction}>
                      <input type="hidden" name="id" value={i.id} />
                      <button className="text-xs font-semibold border border-red-300 text-red-700 rounded px-3 py-1.5 hover:bg-red-50">
                        Cancel
                      </button>
                    </form>
                  </div>
                </li>
              );
            })}
          </ul>
        </Card>
      )}

      {/* ── Current team ── */}
      <Card title={`Who has access (${admins.length})`}>
        <ul className="divide-y divide-black/10 -my-2">
          {admins.map((a) => {
            const perms = parsePerms(a.permsJson);
            const isMe = a.id === me?.id;
            return (
              <li key={a.id} className="py-3.5">
                <details>
                  <summary className="cursor-pointer list-none flex flex-wrap items-baseline gap-x-2 gap-y-1">
                    <span className="font-medium text-navy">{a.name || a.email}</span>
                    {a.name && <span className="text-sm text-ink/55">{a.email}</span>}
                    {a.role === "owner" && (
                      <span className="text-[11px] font-semibold uppercase tracking-wide rounded px-1.5 py-0.5 bg-navy/10 text-navy">
                        Owner
                      </span>
                    )}
                    {isMe && <span className="text-xs text-ink/45">(you)</span>}
                    <span className="text-xs text-ink/45 ml-auto">
                      {permSummary({ role: a.role, perms })} · added {when(a.createdAt)}
                    </span>
                  </summary>

                  <div className="mt-4 rounded-lg border border-black/10 p-4">
                    <form action={updateMemberAction} className="space-y-4">
                      <input type="hidden" name="id" value={a.id} />
                      <PermPicker groups={GRANTABLE_GROUPS} selected={perms} role={a.role} idPrefix={a.id} />
                      <div className="flex flex-wrap gap-2 pt-1">
                        <button type="submit"
                          className="bg-navy text-white font-semibold rounded-md px-5 py-2 text-sm hover:bg-navy/90">
                          Save access
                        </button>
                      </div>
                    </form>

                    {!isMe && (
                      <form action={removeMemberAction} className="mt-3 pt-3 border-t border-black/10">
                        <input type="hidden" name="id" value={a.id} />
                        <button className="text-xs font-semibold border border-red-300 text-red-700 rounded px-3 py-1.5 hover:bg-red-50">
                          Remove {a.name || a.email}
                        </button>
                        <span className="block text-xs text-ink/50 mt-1.5">
                          They are signed out straight away and the account is deleted.
                        </span>
                      </form>
                    )}
                  </div>
                </details>
              </li>
            );
          })}
        </ul>
      </Card>
    </>
  );
}
