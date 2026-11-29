import Link from "next/link";
import { getRooms, getSettings } from "@/lib/data";
import { prisma } from "@/lib/prisma";
import { Icon, type IconName } from "@/components/admin/icons";
import { currentAdmin } from "@/lib/auth";
import { ALL_ITEMS, can, isOwner, permForPath } from "@/lib/perms";
import PushSetup from "@/components/admin/PushSetup";
import { usingKnownPassword } from "@/lib/weak-password";

export const dynamic = "force-dynamic";

export default async function Dashboard({
  searchParams,
}: {
  searchParams: Promise<{ denied?: string }>;
}) {
  const { denied } = await searchParams;
  const me = await currentAdmin();
  // Only offer what this person has been given. A team member who looks after
  // enquiries should not be shown a tile for the hotel's settings.
  const allowed = (href: string) => {
    if (!me) return false;
    const item = permForPath(href);
    if (!item) return true;
    return item.ownerOnly ? isOwner(me) : can(me, item.key);
  };
  const deniedLabel = denied ? ALL_ITEMS.find((i) => i.key === denied)?.label : null;
  const weakPassword = me ? await usingKnownPassword(me.id) : false;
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
  const needsYouAll: { href: string; text: string }[] = [];
  const needsYou = () => needsYouAll.filter((n) => allowed(n.href));
  if (awaiting > 0) needsYouAll.push({ href: "/admin/bookings", text: `${awaiting} booking${awaiting === 1 ? "" : "s"} waiting for your approval` });
  if (unread > 0) needsYouAll.push({ href: "/admin/messages", text: `${unread} unread enquir${unread === 1 ? "y" : "ies"}` });
  if (spam > 0) needsYouAll.push({ href: "/admin/messages?show=spam", text: `${spam} in the spam folder, ready to clear` });

  const allCards: { href: string; title: string; desc: string; icon: IconName }[] = [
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
    ...(isOwner(me ?? { role: "", perms: [] })
      ? [{ href: "/admin/team", title: "Team", desc: "Invite staff and choose what each person sees", icon: "people" as IconName }]
      : []),
  ];
  const cards = allCards.filter((c) => allowed(c.href));

  return (
    <div>
      <h1 className="font-display text-[26px] sm:text-[32px] leading-tight text-navy">
        Welcome back{me?.name ? `, ${me.name.split(" ")[0]}` : ""}
      </h1>
      <p className="text-ink/55 mt-1 mb-7">
        Manage <strong className="text-ink/75 font-medium">{s.siteName}</strong>. Changes go live instantly.
      </p>

      {weakPassword && (
        <div className="mb-7 rounded-xl border border-red-300 bg-red-50 px-5 py-4">
          <p className="font-semibold text-red-800">Your password needs changing</p>
          <p className="text-sm text-red-900/80 mt-1 leading-relaxed">
            You are still signing in with the password the site was set up with. It is written in
            the project files, so it is not private. Anyone who has seen them could sign in as you.
          </p>
          <Link href="/admin/account"
            className="inline-block mt-3 bg-red-700 text-white text-sm font-semibold rounded-md px-4 py-2 hover:bg-red-800">
            Change it now
          </Link>
        </div>
      )}

      <PushSetup />

      {denied && (
        <div className="mb-7 rounded-xl border border-amber-300 bg-amber-50 px-5 py-4 text-sm text-amber-900">
          {deniedLabel
            ? `You do not have access to ${deniedLabel}. Ask the hotel owner if you need it.`
            : "That part of the admin panel is for the hotel owner only."}
        </div>
      )}

      {needsYou().length > 0 && (
        <div className="mb-7 rounded-xl border border-gold/40 bg-gold/[0.07] px-5 py-4">
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-navy/50 mb-2">Needs you</p>
          <ul className="space-y-1.5">
            {needsYou().map((n) => (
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
