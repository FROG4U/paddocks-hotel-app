/**
 * Line icons for the admin.
 *
 * Drawn rather than imported: one consistent weight, they take the colour of
 * whatever they sit in, and they add nothing to what the page has to load.
 * All on a 24 grid with a 1.5 stroke, so they sit evenly beside text.
 */

type P = { className?: string };

function Svg({ className = "w-5 h-5", children }: P & { children: React.ReactNode }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5}
      strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      {children}
    </svg>
  );
}

export const Icon = {
  dashboard: (p: P) => (
    <Svg {...p}><rect x="3" y="3" width="7" height="8" rx="1.5" /><rect x="14" y="3" width="7" height="5" rx="1.5" />
      <rect x="14" y="11" width="7" height="10" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /></Svg>
  ),
  messages: (p: P) => (
    <Svg {...p}><rect x="2.5" y="5" width="19" height="14" rx="2" /><path d="m3.5 7 7.4 5.3a2 2 0 0 0 2.2 0L20.5 7" /></Svg>
  ),
  chat: (p: P) => (
    <Svg {...p}><path d="M21 12a8 8 0 0 1-8 8H8l-4 2 1-4.2A8 8 0 1 1 21 12Z" /><path d="M9 11h6M9 14.5h3.5" /></Svg>
  ),
  bell: (p: P) => (
    <Svg {...p}><path d="M4 17.5a8 8 0 0 1 16 0" /><path d="M2.5 17.5h19" />
      <path d="M12 9.5v-1" /><circle cx="12" cy="7.3" r="1.2" /></Svg>
  ),
  toggle: (p: P) => (
    <Svg {...p}><rect x="2.5" y="7" width="19" height="10" rx="5" /><circle cx="16.5" cy="12" r="2.6" /></Svg>
  ),
  bookings: (p: P) => (
    <Svg {...p}><rect x="4" y="3" width="16" height="18" rx="2" /><path d="M8.5 8.5h7M8.5 12.5h7M8.5 16.5h4" /></Svg>
  ),
  calendar: (p: P) => (
    <Svg {...p}><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" />
      <rect x="7" y="13" width="3" height="3" rx="0.5" /></Svg>
  ),
  tag: (p: P) => (
    <Svg {...p}><path d="M3 11.5V5a2 2 0 0 1 2-2h6.5a2 2 0 0 1 1.4.6l7.5 7.5a2 2 0 0 1 0 2.8l-6.5 6.5a2 2 0 0 1-2.8 0L3.6 12.9A2 2 0 0 1 3 11.5Z" />
      <circle cx="8" cy="8" r="1.4" /></Svg>
  ),
  meals: (p: P) => (
    <Svg {...p}><path d="M6 3v5a2.6 2.6 0 0 0 5.2 0V3" /><path d="M8.6 10.6V21" />
      <path d="M16.6 21V3" /><path d="M16.6 3c2 1.1 3 3 3 5s-1 3.3-3 3.3" /></Svg>
  ),
  ticket: (p: P) => (
    <Svg {...p}><path d="M3 9V7a1 1 0 0 1 1-1h16a1 1 0 0 1 1 1v2a2.5 2.5 0 0 0 0 5v2a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-2a2.5 2.5 0 0 0 0-5Z" />
      <path d="M14 7v1.5M14 11v2M14 15.5V17" /></Svg>
  ),
  sliders: (p: P) => (
    <Svg {...p}><path d="M5 5v5M5 14v5M12 5v2M12 11v8M19 5v9M19 18v1" />
      <circle cx="5" cy="12" r="2" /><circle cx="12" cy="9" r="2" /><circle cx="19" cy="16" r="2" /></Svg>
  ),
  send: (p: P) => (
    <Svg {...p}><path d="M21 3 10.5 13.5" /><path d="M21 3 14.5 21l-4-7.5L3 9.5 21 3Z" /></Svg>
  ),
  people: (p: P) => (
    <Svg {...p}><circle cx="9" cy="8" r="3.2" /><path d="M3 20a6 6 0 0 1 12 0" />
      <path d="M16 5.3a3.2 3.2 0 0 1 0 5.4M17.5 14.4A6 6 0 0 1 21 20" /></Svg>
  ),
  sync: (p: P) => (
    <Svg {...p}><path d="M20 11a8 8 0 0 0-14-4.5L4 9" /><path d="M4 5v4h4" />
      <path d="M4 13a8 8 0 0 0 14 4.5L20 15" /><path d="M20 19v-4h-4" /></Svg>
  ),
  page: (p: P) => (
    <Svg {...p}><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8Z" /><path d="M14 3v5h5" />
      <path d="M8.5 13h7M8.5 16.5h4.5" /></Svg>
  ),
  bed: (p: P) => (
    <Svg {...p}><path d="M3 18V7" /><path d="M3 11h18a0 0 0 0 1 0 0v7" /><path d="M3 18h18" />
      <path d="M7.5 11V9h4a2 2 0 0 1 2 2" /></Svg>
  ),
  map: (p: P) => (
    <Svg {...p}><path d="M12 21s7-5.7 7-11a7 7 0 1 0-14 0c0 5.3 7 11 7 11Z" /><circle cx="12" cy="10" r="2.5" /></Svg>
  ),
  search: (p: P) => (
    <Svg {...p}><circle cx="11" cy="11" r="6.5" /><path d="m16 16 4.5 4.5" /></Svg>
  ),
  cog: (p: P) => (
    <Svg {...p}><circle cx="12" cy="12" r="3" />
      <path d="M12 2.5v2.2M12 19.3v2.2M21.5 12h-2.2M4.7 12H2.5M18.7 5.3l-1.6 1.6M6.9 17.1l-1.6 1.6M18.7 18.7l-1.6-1.6M6.9 6.9 5.3 5.3" /></Svg>
  ),
  external: (p: P) => (
    <Svg {...p}><path d="M14 4h6v6" /><path d="m20 4-8.5 8.5" /><path d="M19 14.5V19a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h4.5" /></Svg>
  ),
  signout: (p: P) => (
    <Svg {...p}><path d="M9 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h3" /><path d="M16 15.5 20 12l-4-3.5" /><path d="M20 12H9.5" /></Svg>
  ),
};

export type IconName = keyof typeof Icon;
