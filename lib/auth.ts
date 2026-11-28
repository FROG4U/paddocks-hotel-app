import "server-only";
import { cookies } from "next/headers";
import { SignJWT, jwtVerify } from "jose";
import bcrypt from "bcryptjs";
import { redirect } from "next/navigation";
import { prisma } from "./prisma";
import { can, parsePerms } from "./perms";

const COOKIE = "paddocks_session";
const secret = new TextEncoder().encode(
  process.env.AUTH_SECRET || "paddocks-dev-secret-change-in-production-0a416c"
);

export type Session = { adminId: string; email: string };

export async function verifyLogin(email: string, password: string) {
  const admin = await prisma.admin.findUnique({ where: { email: email.toLowerCase().trim() } });
  if (!admin) return null;
  const ok = await bcrypt.compare(password, admin.passwordHash);
  if (!ok) return null;
  return admin;
}

export async function createSession(adminId: string, email: string) {
  const token = await new SignJWT({ adminId, email })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(secret);
  const jar = await cookies();
  jar.set(COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  });
}

export async function destroySession() {
  const jar = await cookies();
  jar.delete(COOKIE);
}

export async function getSession(): Promise<Session | null> {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret);
    return { adminId: payload.adminId as string, email: payload.email as string };
  } catch {
    return null;
  }
}

export function hashPassword(pw: string) {
  return bcrypt.hash(pw, 10);
}

/**
 * The signed-in admin, read fresh from the database on every request.
 *
 * Deliberately not cached in the session cookie: when the owner changes
 * someone's ticks, or takes their access away, it must take effect at once
 * rather than whenever they next happen to sign in.
 */
export async function currentAdmin() {
  const s = await getSession();
  if (!s) return null;
  const a = await prisma.admin.findUnique({
    where: { id: s.adminId },
    select: { id: true, email: true, name: true, role: true, permsJson: true },
  });
  if (!a) return null;
  return { ...a, perms: parsePerms(a.permsJson) };
}

/** Use inside a server action: throws the caller back to login if they are not an owner. */
export async function requireOwner() {
  const a = await currentAdmin();
  if (!a) redirect("/admin/login");
  if (a.role !== "owner") redirect("/admin?denied=owner");
  return a;
}

/** Use inside a server action: checks one section key from lib/perms. */
export async function requirePerm(key: string) {
  const a = await currentAdmin();
  if (!a) redirect("/admin/login");
  if (!can(a, key)) redirect("/admin?denied=" + encodeURIComponent(key));
  return a;
}
