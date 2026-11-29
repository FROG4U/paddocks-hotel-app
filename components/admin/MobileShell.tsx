"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { logoutAction } from "@/lib/actions";
import { Icon, type IconName } from "./icons";
import type { NavItem } from "./Sidebar";

/**
 * The phone version of the admin panel.
 *
 * On a laptop the twenty-odd sections sit in a sidebar, which is fine. On a
 * phone that same list was stacked on top of every page, so the hotel had to
 * scroll past the whole menu before seeing a single booking.
 *
 * So: a bar along the bottom with the handful of things used daily, a
 * hamburger for everything else, and a title bar that says where you are.
 * Thumbs reach the bottom of a phone, not the top, which is why the main
 * navigation lives down there.
 */

/** What earns a place on the bottom bar, best first. Four get in. */
const TAB_ORDER = [
  "/admin",
  "/admin/bookings",
  "/admin/calendar",
  "/admin/messages",
  "/admin/rooms",
  "/admin/booking-system",
  "/admin/pages",
  "/admin/chat",
];

export default function MobileShell({
  nav, badges, name, role,
}: {
  nav: NavItem[];
  badges: Record<string, number>;
  name: string;
  role: string;
}) {
  const path = usePathname();
  const [open, setOpen] = useState(false);

  // Close the menu when you go somewhere, and never leave it open behind you.
  useEffect(() => { setOpen(false); }, [path]);

  // Lock the page behind the menu so only the menu scrolls.
  useEffect(() => {
    document.body.style.overflow = open ? "hidden" : "";
    return () => { document.body.style.overflow = ""; };
  }, [open]);

  const links = nav.filter((n) => n.href);
  const isOn = (href: string) =>
    href === "/admin" ? path === "/admin" : path === href || path.startsWith(href + "/");

  const tabs = TAB_ORDER
    .map((href) => links.find((l) => l.href === href))
    .filter((x): x is NavItem => !!x)
    .slice(0, 4);

  const here = [...links].sort((a, b) => b.href!.length - a.href!.length).find((l) => isOn(l.href!));
  const title = path.startsWith("/admin/account") ? "Your account" : here?.label || "Dashboard";
  const menuBadge = links
    .filter((l) => !tabs.some((t) => t.href === l.href))
    .reduce((sum, l) => sum + (badges[l.href!] ?? 0), 0);

  return (
    <>
      {/* ── Title bar ── */}
      <header className="md:hidden sticky top-0 z-30 bg-navy text-white pt-[env(safe-area-inset-top)]">
        <div className="h-14 flex items-center gap-1 px-1">
          <button type="button" onClick={() => setOpen(true)} aria-label="Open the menu"
            className="relative w-11 h-11 grid place-items-center rounded-lg active:bg-white/10">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
              strokeLinecap="round" className="w-6 h-6">
              <path d="M4 7h16M4 12h16M4 17h16" />
            </svg>
            {menuBadge > 0 && (
              <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-gold" />
            )}
          </button>

          <p className="font-display text-[17px] truncate flex-1">{title}</p>

          <Link href="/admin/account" aria-label="Your account"
            className="w-11 h-11 grid place-items-center">
            <span className="w-8 h-8 rounded-full bg-white/15 grid place-items-center text-[13px] font-semibold">
              {(name || "?").trim().charAt(0).toUpperCase()}
            </span>
          </Link>
        </div>
      </header>

      {/* ── Full menu ── */}
      {open && (
        <div className="md:hidden fixed inset-0 z-50 flex">
          <button type="button" aria-label="Close the menu" onClick={() => setOpen(false)}
            className="absolute inset-0 bg-black/50" />

          <nav className="relative w-[84%] max-w-[320px] bg-navy text-white flex flex-col
                          pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]">
            <div className="flex items-start gap-2 px-5 py-4 border-b border-white/10">
              <div className="flex-1 min-w-0">
                <p className="font-display text-[18px] leading-tight">The Paddocks</p>
                <p className="text-[11px] uppercase tracking-[0.14em] text-gold/80 mt-0.5">
                  Admin panel
                </p>
              </div>
              <button type="button" onClick={() => setOpen(false)} aria-label="Close the menu"
                className="-mr-2 w-10 h-10 grid place-items-center rounded-lg active:bg-white/10">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
                  strokeLinecap="round" className="w-5 h-5">
                  <path d="M6 6l12 12M18 6L6 18" />
                </svg>
              </button>
            </div>

            <div className="flex-1 overflow-y-auto overscroll-contain px-3 py-3 space-y-0.5">
              {nav.map((n, i) => {
                if (n.heading) {
                  return (
                    <p key={`h${i}`}
                      className="px-3 pt-5 pb-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-white/35">
                      {n.heading}
                    </p>
                  );
                }
                const on = isOn(n.href!);
                const Ico = Icon[(n.icon as IconName) || "page"];
                const count = badges[n.href!] ?? 0;
                return (
                  <Link key={n.href} href={n.href!}
                    className={`flex items-center gap-3 px-3 py-3 rounded-lg text-[15px] ${
                      on ? "bg-white/12 text-white font-medium" : "text-white/75 active:bg-white/[0.07]"
                    }`}>
                    <Ico className={`w-5 h-5 flex-none ${on ? "text-gold" : "text-white/45"}`} />
                    <span className="truncate">{n.label}</span>
                    {count > 0 && (
                      <span className="ml-auto flex-none bg-gold text-navy text-[11px] font-bold rounded-full min-w-[20px] text-center px-1.5 py-0.5">
                        {count}
                      </span>
                    )}
                  </Link>
                );
              })}
            </div>

            <div className="px-3 py-3 border-t border-white/10 space-y-0.5">
              <Link href="/admin/account"
                className="flex items-center gap-3 px-3 py-3 rounded-lg text-[15px] text-white/75 active:bg-white/[0.07]">
                <span className="w-5 h-5 flex-none rounded-full bg-white/15 grid place-items-center text-[11px] font-semibold">
                  {(name || "?").trim().charAt(0).toUpperCase()}
                </span>
                <span className="truncate">{name || "Your account"}</span>
                <span className="ml-auto text-[11px] text-white/35">{role}</span>
              </Link>
              <a href="/" target="_blank" rel="noopener"
                className="flex items-center gap-3 px-3 py-3 rounded-lg text-[15px] text-white/75 active:bg-white/[0.07]">
                <Icon.external className="w-5 h-5 flex-none text-white/45" />
                View live site
              </a>
              <form action={logoutAction}>
                <button className="w-full flex items-center gap-3 px-3 py-3 rounded-lg text-[15px] text-white/75 active:bg-white/[0.07]">
                  <Icon.signout className="w-5 h-5 flex-none text-white/45" />
                  Sign out
                </button>
              </form>
            </div>
          </nav>
        </div>
      )}

      {/* ── Bottom bar ── */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-black/10
                      pb-[env(safe-area-inset-bottom)]">
        <ul className="flex">
          {tabs.map((t) => {
            const on = isOn(t.href!);
            const Ico = Icon[(t.icon as IconName) || "page"];
            const count = badges[t.href!] ?? 0;
            return (
              <li key={t.href} className="flex-1">
                <Link href={t.href!} aria-current={on ? "page" : undefined}
                  className={`relative flex flex-col items-center justify-center gap-1 h-16 ${
                    on ? "text-navy" : "text-ink/45"
                  }`}>
                  {on && <span className="absolute top-0 w-10 h-[3px] rounded-b bg-gold" />}
                  <span className="relative">
                    <Ico className="w-[22px] h-[22px]" />
                    {count > 0 && (
                      <span className="absolute -top-1.5 -right-2 bg-accent text-white text-[10px] font-bold
                                       rounded-full min-w-[16px] text-center px-1 leading-4">
                        {count > 9 ? "9+" : count}
                      </span>
                    )}
                  </span>
                  <span className="text-[10px] font-medium leading-none truncate max-w-[72px]">
                    {shortLabel(t.label!)}
                  </span>
                </Link>
              </li>
            );
          })}

          <li className="flex-1">
            <button type="button" onClick={() => setOpen(true)}
              className="relative w-full flex flex-col items-center justify-center gap-1 h-16 text-ink/45">
              <span className="relative">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
                  strokeLinecap="round" className="w-[22px] h-[22px]">
                  <path d="M4 7h16M4 12h16M4 17h16" />
                </svg>
                {menuBadge > 0 && (
                  <span className="absolute -top-1 -right-1.5 w-2 h-2 rounded-full bg-accent" />
                )}
              </span>
              <span className="text-[10px] font-medium leading-none">Menu</span>
            </button>
          </li>
        </ul>
      </nav>
    </>
  );
}

/** "Rooms & Prices" will not fit under an icon on a 375px screen. */
function shortLabel(label: string) {
  const short: Record<string, string> = {
    "Rooms & Prices": "Rooms",
    "Rates & Offers": "Rates",
    "Booking System": "Booking",
    "Contact & Settings": "Settings",
    "Discount Codes": "Codes",
    "Marketing List": "Marketing",
  };
  return short[label] || label;
}
