import "server-only";
import bcrypt from "bcryptjs";
import { prisma } from "./prisma";

/**
 * Is this account still using a password that is public knowledge?
 *
 * The starter password used to seed a new install is written in
 * prisma/seed.mjs, which lives in the repository. Anyone who can read the
 * repository can read it, so an account still using it is wide open. The
 * dashboard says so until it is changed.
 *
 * Checked once per account per process, because a bcrypt comparison is
 * deliberately slow and this runs on a page people open all day.
 */
// Listing it here publishes nothing new: it is already in the repository's
// history, which cannot be unpublished. Delete the entry once no account is
// using it, which the dashboard warning will tell you.
const KNOWN_STARTERS = ["Paddocks2026!"];

const checked = new Map<string, boolean>();

export async function usingKnownPassword(adminId: string): Promise<boolean> {
  const cached = checked.get(adminId);
  if (cached !== undefined) return cached;

  const row = await prisma.admin.findUnique({
    where: { id: adminId },
    select: { passwordHash: true },
  });
  let weak = false;
  if (row) {
    for (const candidate of KNOWN_STARTERS) {
      if (await bcrypt.compare(candidate, row.passwordHash)) { weak = true; break; }
    }
  }
  checked.set(adminId, weak);
  return weak;
}

/** Call after a password change so the warning clears straight away. */
export function forgetWeakPassword(adminId: string) {
  checked.delete(adminId);
}
