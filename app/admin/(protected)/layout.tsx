import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { logoutAction } from "@/lib/actions";
import { prisma } from "@/lib/prisma";
import { sendDueReviewEmails } from "@/lib/review-emails";
import Sidebar, { type NavItem } from "@/components/admin/Sidebar";
import { Icon } from "@/components/admin/icons";

export const dynamic = "force-dynamic";

const NAV: (NavItem & { builtinOnly?: boolean })[] = [
  { href: "/admin", label: "Dashboard", icon: "dashboard" },
  { href: "/admin/messages", label: "Messages", icon: "messages" },
  { href: "/admin/chat", label: "Chat", icon: "chat" },
  { heading: "Bookings" },
  { href: "/admin/booking-system", label: "Booking System", icon: "toggle" },
  { href: "/admin/bookings", label: "Bookings", icon: "bookings", builtinOnly: true },
  { href: "/admin/calendar", label: "Calendar", icon: "calendar", builtinOnly: true },
  { href: "/admin/rates", label: "Rates & Offers", icon: "tag", builtinOnly: true },
  { href: "/admin/meal-plans", label: "Meal Plans", icon: "meals", builtinOnly: true },
  { href: "/admin/promo-codes", label: "Discount Codes", icon: "ticket", builtinOnly: true },
  { href: "/admin/booking-rules", label: "Booking Rules", icon: "sliders", builtinOnly: true },
  { href: "/admin/review-emails", label: "Guest Emails", icon: "send", builtinOnly: true },
  { href: "/admin/marketing", label: "Marketing List", icon: "people", builtinOnly: true },
  { href: "/admin/channel-sync", label: "Channel Sync", icon: "sync", builtinOnly: true },
  { heading: "Website" },
  { href: "/admin/pages", label: "Pages", icon: "page" },
  { href: "/admin/rooms", label: "Rooms & Prices", icon: "bed" },
  { href: "/admin/explore", label: "Explore", icon: "map" },
  { href: "/admin/seo", label: "SEO", icon: "search" },
  { href: "/admin/settings", label: "Contact & Settings", icon: "cog" },
];

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const session = await getSession();
  if (!session) redirect("/admin/login");

  const [unread, newBookings, settings, awaiting] = await Promise.all([
    prisma.message.count({ where: { read: false, archived: false, spam: false } }),
    prisma.booking.count({ where: { status: "confirmed", createdAt: { gt: new Date(Date.now() - 48 * 3600000) } } }),
    prisma.siteSettings.findUnique({ where: { id: 1 }, select: { bookingMode: true, siteName: true } }),
    prisma.booking.count({ where: { status: "awaiting_approval" } }),
  ]);
  const builtin = (settings?.bookingMode ?? "builtin") === "builtin";

  // Nudge the review emails along. Never blocks the page or breaks it.
  sendDueReviewEmails().catch(() => {});

  const nav = NAV.filter((n) => !n.builtinOnly || builtin).map(({ builtinOnly, ...n }) => n);
  const badges: Record<string, number> = {
    "/admin/messages": unread,
    "/admin/bookings": awaiting || newBookings,
  };

  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-[#faf7f2]">
      <aside className="md:w-64 md:min-h-screen bg-navy text-white flex flex-col flex-shrink-0">
        <div className="px-5 py-5 border-b border-white/10">
          <p className="font-display text-[19px] leading-tight tracking-wide">The Paddocks</p>
          <p className="text-[11px] uppercase tracking-[0.14em] text-gold/80 mt-0.5">Admin panel</p>
        </div>

        <div className="flex-1 overflow-y-auto">
          <Sidebar nav={nav} badges={badges} />
        </div>

        <div className="px-3 py-3 border-t border-white/10 space-y-0.5">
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

      <main className="flex-1 px-5 py-6 sm:px-10 sm:py-9 min-w-0">
        <div className="max-w-5xl">{children}</div>
      </main>
    </div>
  );
}
