import { currentAdmin } from "@/lib/auth";
import { redirect } from "next/navigation";
import { permSummary, parsePerms } from "@/lib/perms";
import { usingKnownPassword } from "@/lib/weak-password";
import { changeMyNameAction } from "@/lib/team-actions";
import { Card, SavedBanner, Text } from "@/components/admin/fields";
import PasswordForm from "./PasswordForm";

export const dynamic = "force-dynamic";

export default async function AccountPage({
  searchParams,
}: {
  searchParams: Promise<{ ok?: string }>;
}) {
  const sp = await searchParams;
  const me = await currentAdmin();
  if (!me) redirect("/admin/login");

  const weak = await usingKnownPassword(me.id);

  return (
    <>
      <h1 className="font-display text-[26px] sm:text-3xl text-navy mb-1">Your account</h1>
      <p className="text-ink/60 mb-6">
        Your own sign-in details. Nobody else can see or set your password, not even an owner.
      </p>

      <SavedBanner show={!!sp.ok} text={sp.ok} />

      {weak && (
        <div className="mb-6 rounded-xl border border-red-300 bg-red-50 px-5 py-4">
          <p className="font-semibold text-red-800">Change this password now</p>
          <p className="text-sm text-red-900/80 mt-1 leading-relaxed">
            You are still using the password this site was set up with. It is written in the
            project files, so anyone who can read them can sign in as you. Pick a new one below
            and this warning will go.
          </p>
        </div>
      )}

      <Card title="Change your password">
        <PasswordForm />
      </Card>

      <Card title="Your details">
        <form action={changeMyNameAction} className="space-y-4 max-w-sm">
          <Text label="Your name" name="name" defaultValue={me.name || ""}
            hint="Shown in the menu and on invitations you send." />
          <button type="submit"
            className="bg-navy text-white font-semibold rounded-md px-6 py-2.5 hover:bg-navy/90">
            Save name
          </button>
        </form>

        <dl className="pt-4 mt-4 border-t border-black/10 text-sm space-y-1.5">
          <div className="flex gap-2">
            <dt className="text-ink/55 w-28 flex-none">Email</dt>
            <dd className="text-navy">{me.email}</dd>
          </div>
          <div className="flex gap-2">
            <dt className="text-ink/55 w-28 flex-none">Role</dt>
            <dd className="text-navy">{me.role === "owner" ? "Owner" : "Team member"}</dd>
          </div>
          <div className="flex gap-2">
            <dt className="text-ink/55 w-28 flex-none">You can see</dt>
            <dd className="text-navy">{permSummary({ role: me.role, perms: parsePerms(me.permsJson) })}</dd>
          </div>
        </dl>
      </Card>
    </>
  );
}
