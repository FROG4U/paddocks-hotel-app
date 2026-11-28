"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon, type IconName } from "./icons";

export type NavItem = { heading?: string; href?: string; label?: string; icon?: IconName };

/**
 * The admin's menu.
 *
 * It highlights where you are, which the old one never did: with nineteen
 * entries and several pages that look alike, it was easy to lose your place.
 */
export default function Sidebar({ nav, badges }: { nav: NavItem[]; badges: Record<string, number> }) {
  const path = usePathname();

  const isOn = (href: string) =>
    href === "/admin" ? path === "/admin" : path === href || path.startsWith(href + "/");

  return (
    <nav className="px-3 py-3 space-y-0.5">
      {nav.map((n, i) => {
        if (n.heading) {
          return (
            <p key={`h${i}`} className="px-3 pt-5 pb-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-white/35">
              {n.heading}
            </p>
          );
        }
        const on = isOn(n.href!);
        const Ico = n.icon ? Icon[n.icon] : Icon.page;
        const count = badges[n.href!] ?? 0;

        return (
          <Link key={n.href} href={n.href!} aria-current={on ? "page" : undefined}
            className={`group relative flex items-center gap-3 pl-3 pr-2.5 py-2 rounded-lg text-sm transition-colors ${
              on ? "bg-white/12 text-white font-medium" : "text-white/70 hover:bg-white/[0.07] hover:text-white"
            }`}>
            {on && <span className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-full bg-gold" />}
            <Ico className={`w-[18px] h-[18px] flex-none ${on ? "text-gold" : "text-white/45 group-hover:text-white/70"}`} />
            <span className="truncate">{n.label}</span>
            {count > 0 && (
              <span className="ml-auto flex-none bg-gold text-navy text-[11px] font-bold rounded-full min-w-[20px] text-center px-1.5 py-0.5">
                {count}
              </span>
            )}
          </Link>
        );
      })}
    </nav>
  );
}
