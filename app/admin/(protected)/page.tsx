import Link from "next/link";
import { getRooms, getSettings } from "@/lib/data";
import { prisma } from "@/lib/prisma";
import { Icon, type IconName } from "@/components/admin/icons";

export const dynamic = "force-dynamic";

export default async function Dashboard() {
  const [upcoming, awaiting, rooms, pages, explore, unread, spam, s] = await Promise.all([
    prisma.booking.count({ where: { status: "confirmed", checkOut: { gt: new Date().toISOString().slice(0, 10) } } }),
    prisma.booking.count({ where: { status: "awaiting_approval" } }),
    getRooms(),
    prisma.page.count(),
    prisma.exploreItem.count(),
    prisma.message.count({ where: { read: false, archived: false, spam: false } }),
    prisma.message.count({ where: { spam: true } }),
    getSettings(),
  ]);

  const builtin = s.bookingMode === "builtin";
  const bookable = rooms.filter((r) => r.bookable && r.basePrice > 0).length;

  // Anything the hotel needs to act on, said plainly and only when it is true.
  const needsYou: { href: string; text: string }[] = [];
  if (awaiting > 0) needsYou.push({ href: "/admin/bookings", text: `${awaiting} booking${awaiting === 1 ? "" : "s"} waiting for your approval` });
  if (unread > 0) needsYou.push({ href: "/admin/messages", text: `${unread} unread enquir${unread === 1 ? "y" : "ies"}` });
  if (spam > 0) needsYou.push({ href: "/admin/messages?show=spam", text: `${spam} in the spam folder, ready to clear` });

  const cards: { href: string; title: string; desc: string; icon: IconName }[] = [
    ...(builtin
      ? [
          { href: "/admin/bookings", title: "Bookings", desc: `${upcoming} upcoming stay${upcoming === 1 ? "" : "s"}`, icon: "bookings" as IconName },
          { href: "/admin/calendar", title: "Calendar", desc: "Every room at a glance, and block dates", icon: "calendar" as IconName },
          { href: "/admin/rates", title: "Rates & Offers", desc: `${bookable} room type${bookable === 1 ? "" : "s"} priced, plus date discounts`, icon: "tag" as IconName },
        ]
      : [{ href: "/admin/booking-system", title: "Booking System", desc: "Online booking is switched off", icon: "toggle" as IconName }]),
    { href: "/admin/messages", title: "Messages", desc: unread > 0 ? `${unread} waiting` : "Enquiries from the website", icon: "messages" },
    { href: "/admin/rooms", title: "Rooms & Prices", desc: `${rooms.length} room types, photos and wording`, icon: "bed" },
    { href: "/admin/pages", title: "Pages", desc: `${pages} pages of text, headings and photos`, icon: "page" },
    { href: "/admin/explore", title: "Explore", desc: `${explore} places to visit nearby`, icon: "map" },
    { href: "/admin/seo", title: "SEO", desc: "How Google sees the site", icon: "search" },
    { href: "/admin/settings", title: "Contact & Settings", desc: "Address, phone, hours, social, branding", icon: "cog" },
  ];

  return (
    <div>
      <h1 className="font-display text-[32px] leading-tight text-navy">Welcome back</h1>
      <p className="text-ink/55 mt-1 mb-7">
        Manage <strong className="text-ink/75 font-medium">{s.siteName}</strong>. Changes go live instantly.
      </p>

      {needsYou.length > 0 && (
        <div className="mb-7 rounded-xl border border-gold/40 bg-gold/[0.07] px-5 py-4">
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-navy/50 mb-2">Needs you</p>
          <ul className="space-y-1.5">
            {needsYou.map((n) => (
              <li key={n.text}>
                <Link href={n.href} className="group inline-flex items-center gap-2 text-sm text-navy hover:underline">
                  <span className="w-1.5 h-1.5 rounded-full bg-gold flex-none" />
                  {n.text}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {cards.map((c) => {
          const Ico = Icon[c.icon];
          return (
            <Link key={c.href} href={c.href}
              className="group bg-white rounded-xl border border-black/[0.08] p-5 transition
                         hover:border-navy/25 hover:shadow-[0_2px_14px_rgba(10,65,108,0.08)]">
              <span className="inline-flex items-center justify-center w-10 h-10 rounded-lg bg-cream/70 text-navy/70
                               group-hover:bg-navy group-hover:text-white transition-colors mb-3.5">
                <Ico className="w-5 h-5" />
              </span>
              <h2 className="font-display text-[17px] text-navy">{c.title}</h2>
              <p className="text-[13px] text-ink/55 mt-1 leading-relaxed">{c.desc}</p>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
