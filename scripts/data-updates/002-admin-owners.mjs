// Everyone who could already sign in before the Team page existed becomes an
// owner. Without this the hotel would publish the update and find themselves
// locked out of their own settings.
export const name = "002-admin-owners";

export async function apply(prisma, log) {
  const r = await prisma.admin.updateMany({
    where: { role: { not: "owner" } },
    data: { role: "owner", permsJson: "[]" },
  });
  log(`  ${r.count} existing account(s) marked as owner`);
}
