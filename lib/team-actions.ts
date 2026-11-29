"use server";

import crypto from "crypto";
import bcrypt from "bcryptjs";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { prisma } from "./prisma";
import { currentAdmin, requireOwner, hashPassword, createSession } from "./auth";
import { GRANTABLE_KEYS } from "./perms";
import { sendAdminInvite } from "./email";
import { forgetWeakPassword } from "./weak-password";

const INVITE_DAYS = 7;

function str(fd: FormData, key: string) {
  const v = fd.get(key);
  return typeof v === "string" ? v.trim() : "";
}

/** Only keys we recognise get stored, whatever the form posts. */
function permsFrom(fd: FormData) {
  const picked = fd.getAll("perms").filter((v): v is string => typeof v === "string");
  return GRANTABLE_KEYS.filter((k) => picked.includes(k));
}

function back(msg: string, kind: "ok" | "error" = "ok", extra = "") {
  redirect(`/admin/team?${kind}=${encodeURIComponent(msg)}${extra}`);
}

// ── Invite someone ──
export async function inviteTeamAction(fd: FormData) {
  const me = await requireOwner();
  const email = str(fd, "email").toLowerCase();
  const name = str(fd, "name");
  const role = str(fd, "role") === "owner" ? "owner" : "member";
  const perms = role === "owner" ? GRANTABLE_KEYS : permsFrom(fd);

  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) back("That does not look like an email address.", "error");
  if (role === "member" && perms.length === 0) {
    back("Tick at least one section, otherwise they will sign in and see nothing.", "error");
  }

  const existing = await prisma.admin.findUnique({ where: { email } });
  if (existing) back(`${email} already has an account. Change their access in the list below.`, "error");

  // One live invite per address: inviting again replaces the old link.
  await prisma.adminInvite.deleteMany({ where: { email, acceptedAt: null } });

  const invite = await prisma.adminInvite.create({
    data: {
      email, name, role,
      permsJson: JSON.stringify(perms),
      token: crypto.randomBytes(24).toString("base64url"),
      invitedBy: me.name || me.email,
      expiresAt: new Date(Date.now() + INVITE_DAYS * 86400000),
    },
  });

  const sent = await sendAdminInvite(invite.id).catch(() => false);
  revalidatePath("/admin/team");
  back(
    sent
      ? `Invitation emailed to ${email}. The link works for ${INVITE_DAYS} days.`
      : `Invitation created for ${email}, but the email could not be sent. Copy the link below and send it to them yourself.`,
    sent ? "ok" : "error",
    `&show=${invite.id}`
  );
}

export async function resendInviteAction(fd: FormData) {
  await requireOwner();
  const id = str(fd, "id");
  const invite = await prisma.adminInvite.findUnique({ where: { id } });
  if (!invite || invite.acceptedAt) back("That invitation is no longer waiting.", "error");

  // A fresh link and a fresh week, so an expired invite can simply be sent again.
  await prisma.adminInvite.update({
    where: { id },
    data: {
      token: crypto.randomBytes(24).toString("base64url"),
      expiresAt: new Date(Date.now() + INVITE_DAYS * 86400000),
    },
  });
  const sent = await sendAdminInvite(id).catch(() => false);
  revalidatePath("/admin/team");
  back(sent ? `New invitation sent to ${invite!.email}.`
            : `New link created, but the email did not send. Copy it below.`,
       sent ? "ok" : "error", `&show=${id}`);
}

export async function revokeInviteAction(fd: FormData) {
  await requireOwner();
  const id = str(fd, "id");
  await prisma.adminInvite.deleteMany({ where: { id, acceptedAt: null } });
  revalidatePath("/admin/team");
  back("Invitation cancelled. That link no longer works.");
}

// ── Change what someone can see ──
export async function updateMemberAction(fd: FormData) {
  const me = await requireOwner();
  const id = str(fd, "id");
  const target = await prisma.admin.findUnique({ where: { id } });
  if (!target) back("That person was not found.", "error");

  const role = str(fd, "role") === "owner" ? "owner" : "member";
  const perms = role === "owner" ? GRANTABLE_KEYS : permsFrom(fd);

  // Never let the last owner demote themselves and lock everyone out.
  if (target!.role === "owner" && role !== "owner") {
    const owners = await prisma.admin.count({ where: { role: "owner" } });
    if (owners <= 1) back("You are the only owner, so you cannot step down. Make someone else an owner first.", "error");
    if (target!.id === me.id) back("You cannot remove your own owner access. Ask the other owner to do it.", "error");
  }
  if (role === "member" && perms.length === 0) {
    back("Tick at least one section, otherwise they will sign in and see nothing.", "error");
  }

  await prisma.admin.update({
    where: { id },
    data: { role, permsJson: JSON.stringify(perms) },
  });
  revalidatePath("/admin/team");
  back(`Saved. ${target!.name || target!.email} will see the change straight away.`);
}

export async function removeMemberAction(fd: FormData) {
  const me = await requireOwner();
  const id = str(fd, "id");
  if (id === me.id) back("You cannot remove your own account.", "error");

  const target = await prisma.admin.findUnique({ where: { id } });
  if (!target) back("That person was not found.", "error");
  if (target!.role === "owner") {
    const owners = await prisma.admin.count({ where: { role: "owner" } });
    if (owners <= 1) back("You cannot remove the last owner.", "error");
  }

  await prisma.admin.delete({ where: { id } });
  revalidatePath("/admin/team");
  back(`${target!.name || target!.email} no longer has access. They are signed out immediately.`);
}

// ── Accepting an invitation (no login required) ──
export async function acceptInviteAction(_prev: unknown, fd: FormData) {
  const token = str(fd, "token");
  const name = str(fd, "name");
  const password = str(fd, "password");
  const confirm = str(fd, "confirm");

  const invite = await prisma.adminInvite.findUnique({ where: { token } });
  if (!invite || invite.acceptedAt || invite.expiresAt < new Date()) {
    return { error: "This invitation link is no longer valid. Ask the hotel to send you a new one." };
  }
  if (!name) return { error: "Please enter your name." };
  if (password.length < 8) return { error: "Please use a password of at least 8 characters." };
  if (password !== confirm) return { error: "The two passwords do not match." };

  const taken = await prisma.admin.findUnique({ where: { email: invite.email } });
  if (taken) return { error: "An account already exists for this email address. Try signing in instead." };

  const admin = await prisma.admin.create({
    data: {
      email: invite.email,
      name,
      passwordHash: await hashPassword(password),
      role: invite.role,
      permsJson: invite.permsJson,
    },
  });
  await prisma.adminInvite.update({ where: { id: invite.id }, data: { acceptedAt: new Date() } });
  await createSession(admin.id, admin.email);
  redirect("/admin");
}

/** Used by the Team page to show the live link next to a pending invite. */
export async function inviteUrl(token: string) {
  const s = await prisma.siteSettings.findUnique({ where: { id: 1 }, select: { siteUrl: true } });
  const base = (s?.siteUrl || "https://paddockshotel.com").replace(/\/$/, "");
  return `${base}/admin/invite/${token}`;
}

export async function whoAmI() {
  return currentAdmin();
}

// ── Your own account ──

/**
 * Change your own password.
 *
 * Separate from the Team page on purpose: nobody, owner included, ever gets
 * to type someone else's password. The current one has to be given, so a
 * borrowed open laptop cannot be used to lock the real owner out.
 */
export async function changeMyPasswordAction(_prev: unknown, fd: FormData) {
  const me = await currentAdmin();
  if (!me) redirect("/admin/login");

  const current = str(fd, "current");
  const next = str(fd, "next");
  const confirm = str(fd, "confirm");

  const row = await prisma.admin.findUnique({ where: { id: me.id } });
  if (!row) redirect("/admin/login");

  const ok = await bcrypt.compare(current, row!.passwordHash);
  if (!ok) return { error: "That is not your current password." };
  if (next.length < 10) return { error: "Please use a password of at least 10 characters." };
  if (next === current) return { error: "That is the password you already have." };
  if (next !== confirm) return { error: "The two new passwords do not match." };

  await prisma.admin.update({
    where: { id: me.id },
    data: { passwordHash: await hashPassword(next) },
  });
  forgetWeakPassword(me.id);
  revalidatePath("/admin");
  return { ok: "Password changed. Use the new one next time you sign in." };
}

/** Change the name shown on your account. */
export async function changeMyNameAction(fd: FormData) {
  const me = await currentAdmin();
  if (!me) redirect("/admin/login");
  const name = str(fd, "name");
  if (name) await prisma.admin.update({ where: { id: me.id }, data: { name } });
  revalidatePath("/admin");
  redirect("/admin/account?ok=" + encodeURIComponent("Name updated."));
}
