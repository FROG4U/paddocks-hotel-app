/**
 * Who can see what in the admin panel.
 *
 * One list, used three ways: to draw the menu, to tick the boxes on the Team
 * page, and to stop someone typing a URL for a page they were not given.
 */

export type PermItem = {
  key: string;
  label: string;
  href: string;
  icon: string;
  /** Only shown when the hotel is taking bookings on this site (not innRoad). */
  builtinOnly?: boolean;
  /** Owners only - never offered as a tick box. */
  ownerOnly?: boolean;
};

export type PermGroup = { key: string; label: string; blurb: string; items: PermItem[] };

export const PERM_GROUPS: PermGroup[] = [
  {
    key: "enquiries",
    label: "Enquiries",
    blurb: "Messages from the contact form and the live chat on the website.",
    items: [
      { key: "messages", label: "Messages", href: "/admin/messages", icon: "messages" },
      { key: "chat", label: "Chat", href: "/admin/chat", icon: "chat" },
    ],
  },
  {
    key: "bookings",
    label: "Bookings",
    blurb: "Room bookings, the availability calendar, prices, offers and guest emails.",
    items: [
      { key: "bookingSystem", label: "Booking System", href: "/admin/booking-system", icon: "toggle" },
      { key: "bookings", label: "Bookings", href: "/admin/bookings", icon: "bookings", builtinOnly: true },
      { key: "calendar", label: "Calendar", href: "/admin/calendar", icon: "calendar", builtinOnly: true },
      { key: "rates", label: "Rates & Offers", href: "/admin/rates", icon: "tag", builtinOnly: true },
      { key: "mealPlans", label: "Meal Plans", href: "/admin/meal-plans", icon: "meals", builtinOnly: true },
      { key: "promoCodes", label: "Discount Codes", href: "/admin/promo-codes", icon: "ticket", builtinOnly: true },
      { key: "bookingRules", label: "Booking Rules", href: "/admin/booking-rules", icon: "sliders", builtinOnly: true },
      { key: "reviewEmails", label: "Guest Emails", href: "/admin/review-emails", icon: "send", builtinOnly: true },
      { key: "marketing", label: "Marketing List", href: "/admin/marketing", icon: "people", builtinOnly: true },
      { key: "channelSync", label: "Channel Sync", href: "/admin/channel-sync", icon: "sync", builtinOnly: true },
      { key: "giftCards", label: "Gift Cards", href: "/admin/gift-cards", icon: "ticket" },
    ],
  },
  {
    key: "website",
    label: "Website",
    blurb: "The public pages, room descriptions and photos, and how the site reads on Google.",
    items: [
      { key: "pages", label: "Pages", href: "/admin/pages", icon: "page" },
      { key: "menus", label: "Food Menus", href: "/admin/menus", icon: "meals" },
      { key: "rooms", label: "Rooms & Prices", href: "/admin/rooms", icon: "bed" },
      { key: "explore", label: "Explore", href: "/admin/explore", icon: "map" },
      { key: "seo", label: "SEO", href: "/admin/seo", icon: "search" },
    ],
  },
  {
    key: "hotel",
    label: "Hotel details",
    blurb: "Address, phone, opening hours, logo and colours. Changes show on every page.",
    items: [
      { key: "settings", label: "Contact & Settings", href: "/admin/settings", icon: "cog" },
    ],
  },
  {
    key: "owner",
    label: "Owner only",
    blurb: "Managing who has access, and publishing updates to the live site. Owners only.",
    items: [
      { key: "team", label: "Team", href: "/admin/team", icon: "people", ownerOnly: true },
      { key: "update", label: "Update", href: "/admin/update", icon: "sync", ownerOnly: true },
    ],
  },
];

export const ALL_ITEMS: PermItem[] = PERM_GROUPS.flatMap((g) => g.items);

/** The keys a member can actually be given. Owner-only pages are never offered. */
export const GRANTABLE: PermItem[] = ALL_ITEMS.filter((i) => !i.ownerOnly);
export const GRANTABLE_KEYS = GRANTABLE.map((i) => i.key);

/** Groups with their owner-only pages stripped out, for the tick boxes. */
export const GRANTABLE_GROUPS = PERM_GROUPS
  .map((g) => ({ ...g, items: g.items.filter((i) => !i.ownerOnly) }))
  .filter((g) => g.items.length > 0);

export function parsePerms(json: string | null | undefined): string[] {
  if (!json) return [];
  try {
    const v = JSON.parse(json);
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

export type Viewer = { role: string; perms: string[] };

export function isOwner(v: Viewer) {
  return v.role === "owner";
}

/** Can this person open that admin section? Owners can open everything. */
export function can(v: Viewer, key: string) {
  return isOwner(v) || v.perms.includes(key);
}

/**
 * Which section a URL belongs to. Longest href first, so /admin/booking-rules
 * is never mistaken for /admin/bookings.
 */
const BY_LENGTH = [...ALL_ITEMS].sort((a, b) => b.href.length - a.href.length);

export function permForPath(pathname: string): PermItem | null {
  const p = pathname.split("?")[0].replace(/\/+$/, "") || "/admin";
  if (p === "/admin") return null; // the dashboard is open to everyone who can sign in
  return BY_LENGTH.find((i) => p === i.href || p.startsWith(i.href + "/")) ?? null;
}

/** A readable summary for the team list, e.g. "Messages, Bookings +3 more". */
export function permSummary(v: Viewer) {
  if (isOwner(v)) return "Everything";
  const labels = GRANTABLE.filter((i) => v.perms.includes(i.key)).map((i) => i.label);
  if (labels.length === 0) return "Nothing yet";
  if (labels.length === GRANTABLE.length) return "Everything except the team";
  if (labels.length <= 3) return labels.join(", ");
  return `${labels.slice(0, 2).join(", ")} +${labels.length - 2} more`;
}
