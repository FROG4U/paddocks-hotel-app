import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { currentAdmin } from "@/lib/auth";
import { logoutAction } from "@/lib/actions";
import { prisma } from "@/lib/prisma";
import { sendDueReviewEmails } from "@/lib/review-emails";
import { PERM_GROUPS, can, isOwner, permForPath } from "@/lib/perms";
import Sidebar, { type NavItem } from "@/components/admin/Sidebar";
import { Icon, type IconName } from "@/components/admin/icons";
import ServiceWorkerRegister from "@/components/admin/ServiceWorkerRegister";
import MobileShell from "@/components/admin/MobileShell";

export const dynamic = "force-dynamic";

// The admin panel is the part that gets added to a phone's Home Screen, so
// the manifest is advertised here and not on the public pages.
export const viewport = {
  // Tints the phone's status bar to match the title bar, so the installed
  // app does not show a white strip above it.
  themeColor: "#0a416c",
  // Lets the bars run under the notch and the home indicator; the padding
  // for those is in MobileShell.
  viewportFit: "cover" as const,
  initialScale: 1,
  // Zoom is left alone on purpose. Every field is already 16px, so iOS has
  // no reason to zoom when one is tapped, and blocking it would only stop
  // someone pinching in to read something.
};

export const metadata = {
  title: "The Paddocks Hotel - Admin",
  manifest: "/manifest.webmanifest",
  robots: { index: false, follow: false },
  appleWebApp: { capable: true, title: "Paddocks", statusBarStyle: "black-translucent" as const },
  icons: {
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180" }],
    icon: [{ url: "/icon-192.png", sizes: "192x192", type: "image/png" }],
  },
};

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const me = await currentAdmin();
  if (!me) redirect("/admin/login");

  const [unread, newBookings, settings, awaiting] = await Promise.all([
    prisma.message.count({ where: { read: false, archived: false, spam: false } }),
    prisma.booking.count({ where: { status: "confirmed", createdAt: { gt: new Date(Date.now() - 48 * 3600000) } } }),
    prisma.siteSettings.findUnique({ where: { id: 1 }, select: { bookingMode: true, siteName: true } }),
    prisma.booking.count({ where: { status: "awaiting_approval" } }),
  ]);

  // A chat nobody has opened since the visitor last spoke. Shown on the menu
  // so a waiting guest is visible even if the notification was missed.
  const waitingChats = await prisma.chatConversation.count({
    where: { OR: [{ hotelReadAt: null }, { hotelReadAt: { lt: prisma.chatConversation.fields.updatedAt } }] },
  }).catch(() => 0);
  const builtin = (settings?.bookingMode ?? "builtin") === "builtin";

  // Stop anyone opening a section by typing the URL. One gate, every page.
  const path = (await headers()).get("x-admin-path") || "";
  const needed = permForPath(path);
  if (needed) {
    const allowed = needed.ownerOnly ? isOwner(me) : can(me, needed.key);
    if (!allowed) redirect("/admin?denied=" + encodeURIComponent(needed.key));
  }

  // Nudge the review emails along. Never blocks the page or breaks it.
  sendDueReviewEmails().catch(() => {});
  // Gift cards bought for a birthday next month go out on the day.
  import("@/lib/gift-card-flow").then((m) => m.sendDueGiftCards()).catch(() => {});
  // Damage claims the guest was told about and did not query. Only ever
  // charges what was already agreed and already in the guest's email, so a
  // claim cannot sit past the date the guest was promised just because
  // nobody has set the daily job up yet.
  import("@/lib/damage").then((m) => m.chargeDueClaims()).catch(() => {});

  // Build the menu from the same list the Team page ticks, so the two can
  // never drift apart.
  const nav: NavItem[] = [{ href: "/admin", label: "Dashboard", icon: "dashboard" }];
  for (const group of PERM_GROUPS) {
    const visible = group.items.filter((i) => {
      if (i.builtinOnly && !builtin) return false;
      return i.ownerOnly ? isOwner(me) : can(me, i.key);
    });
    if (visible.length === 0) continue;
    if (group.key !== "enquiries") nav.push({ heading: group.label });
    for (const i of visible) nav.push({ href: i.href, label: i.label, icon: i.icon as IconName });
  }

  const badges: Record<string, number> = {
    "/admin/messages": unread,
    "/admin/bookings": awaiting || newBookings,
    "/admin/chat": waitingChats,
  };

  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-[#faf7f2]">
      <ServiceWorkerRegister />

      {/* Phones get a title bar, a drawer and a bottom bar instead. */}
      <MobileShell nav={nav} badges={badges} name={me.name || me.email}
        role={isOwner(me) ? "Owner" : "Team member"} />

      <aside className="hidden md:flex md:w-64 md:min-h-screen bg-navy text-white flex-col flex-shrink-0">
        <div className="px-5 py-5 border-b border-white/10">
          <p className="font-display text-[19px] leading-tight tracking-wide">The Paddocks</p>
          <p className="text-[11px] uppercase tracking-[0.14em] text-gold/80 mt-0.5">Admin panel</p>
        </div>

        <div className="flex-1 overflow-y-auto">
          <Sidebar nav={nav} badges={badges} />
        </div>

        <div className="px-3 py-3 border-t border-white/10 space-y-0.5">
          <a href="/admin/account"
            className="block px-3 py-2 rounded-lg hover:bg-white/[0.07] group">
            <p className="text-[13px] text-white/80 truncate group-hover:text-white">
              {me.name || me.email}
            </p>
            <p className="text-[11px] text-white/40">
              {isOwner(me) ? "Owner" : "Team member"} · your account
            </p>
          </a>
          <a href="/" target="_blank" rel="noopener"
            className="flex items-center gap-3 px-3 py-2 rounded-lg text-sm text-white/70 hover:bg-white/[0.07] hover:text-white">
            <Icon.external className="w-[18px] h-[18px] flex-none text-white/45" />
            View live site
          </a>
          <form action={logoutAction}>
            <button className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm text-white/70 hover:bg-white/[0.07] hover:text-white">
              <Icon.signout className="w-[18px] h-[18px] flex-none text-white/45" />
              Sign out
            </button>
          </form>
        </div>
      </aside>

      {/* pb-24 keeps the bottom bar from sitting on top of the last control. */}
      <main className="flex-1 px-4 py-5 sm:px-10 sm:py-9 pb-24 md:pb-9 min-w-0">
        <div className="max-w-5xl">{children}</div>
      </main>
    </div>
  );
}
