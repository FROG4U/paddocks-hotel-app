import { ALLERGEN_BY_KEY } from "@/lib/allergens";

/**
 * One small drawing per allergen, on a 24 grid at a single stroke weight,
 * taking the colour of whatever it sits in. Drawn here so nothing extra has
 * to load and the set can never go out of step with lib/allergens.ts.
 */
const PATHS: Record<string, React.ReactNode> = {
  vegetarian: (<><path d="M12 21c0-6 3-10 8-12-1 7-4 10-8 12Z" /><path d="M12 21c0-5-2.5-8.5-7-10 .8 5.8 3.3 8.7 7 10Z" /><path d="M12 21v-3" /></>),
  vegan: (<><path d="M5 5c9 0 14 4.5 14 11 0 .8-.1 1.6-.3 2.3" /><path d="M18.7 18.3C11 19.5 5 15.5 5 8.5" /><path d="M4 21c2.5-3.5 6-6 10.5-7.5" /></>),
  gluten: (<><path d="M12 21V8" /><path d="M12 8c0-2.2 1.3-4 3-5 .6 2.4-.4 4.4-3 5Z" /><path d="M12 13c0-2.2 1.3-4 3-5 .6 2.4-.4 4.4-3 5Z" /><path d="M12 18c0-2.2 1.3-4 3-5 .6 2.4-.4 4.4-3 5Z" /><path d="M12 8C12 5.8 10.7 4 9 3c-.6 2.4.4 4.4 3 5Z" /><path d="M12 13c0-2.2-1.3-4-3-5-.6 2.4.4 4.4 3 5Z" /><path d="M12 18c0-2.2-1.3-4-3-5-.6 2.4.4 4.4 3 5Z" /></>),
  crustaceans: (<><ellipse cx="12" cy="13" rx="4" ry="5" /><path d="M8.5 9 5 5.5M15.5 9 19 5.5" /><path d="M5 5.5 3.2 7.8M19 5.5l1.8 2.3" /><path d="M8 13H4.5M16 13h3.5M8.5 16.5 5.5 18.5M15.5 16.5l3 2" /></>),
  eggs: (<><path d="M12 21c-3.3 0-6-2.5-6-5.8C6 10.5 9 3 12 3s6 7.5 6 12.2c0 3.3-2.7 5.8-6 5.8Z" /><circle cx="12" cy="14.5" r="2.5" /></>),
  fish: (<><path d="M3 12c3-3.5 6.5-5 10-5s6 1.8 8 5c-2 3.2-4.5 5-8 5s-7-1.5-10-5Z" /><path d="M16.5 12h.01" /><path d="M3 12c1.5 1 1.5 3 0 4" /></>),
  peanuts: (<><path d="M12 3c2.2 0 4 1.7 4 3.8 0 1.4-.8 2.3-.8 3.7s.8 2.3.8 3.7c0 2.1-1.8 3.8-4 3.8s-4-1.7-4-3.8c0-1.4.8-2.3.8-3.7s-.8-2.3-.8-3.7C8 4.7 9.8 3 12 3Z" /><path d="M9.5 8.5h5M9.5 15h5" /></>),
  soya: (<><path d="M5 15c0-5 3.5-9 8.5-9 .5 2.5-.5 4.5-2.5 6" /><ellipse cx="13" cy="15.5" rx="6" ry="3.5" transform="rotate(-20 13 15.5)" /><circle cx="10.5" cy="16.5" r="1" /><circle cx="14.5" cy="14.5" r="1" /></>),
  dairy: (<><path d="M9 3h6l-.6 3.2 2.1 3.3V21H7.5V9.5l2.1-3.3L9 3Z" /><path d="M7.5 13h9" /></>),
  nuts: (<><path d="M12 3c3.9 0 7 3.6 7 8s-3.1 10-7 10-7-5.6-7-10 3.1-8 7-8Z" /><path d="M12 5.5v14M12 9.5 8.5 7M12 9.5 15.5 7M12 14l-3.5-2.5M12 14l3.5-2.5" /></>),
  celery: (<><path d="M8 21c-.5-5 0-9 1.5-12M12 21c0-6 .3-10 1-13M16 21c.4-5 0-8.5-1-11" /><path d="M6.5 8.5c1.5-2 3.5-3 5.5-3s4 1 5.5 3" /></>),
  mustard: (<><path d="M9.5 8h5l1 11a1.5 1.5 0 0 1-1.5 1.6h-4A1.5 1.5 0 0 1 8.5 19l1-11Z" /><path d="M10 8V5.5A1.5 1.5 0 0 1 11.5 4h1A1.5 1.5 0 0 1 14 5.5V8" /><path d="M9 12.5h6" /></>),
  sesame: (<><ellipse cx="8" cy="9" rx="2.2" ry="3" transform="rotate(-25 8 9)" /><ellipse cx="15.5" cy="11" rx="2.2" ry="3" transform="rotate(20 15.5 11)" /><ellipse cx="11" cy="16.5" rx="2.2" ry="3" transform="rotate(-10 11 16.5)" /></>),
  sulphites: (<><path d="M9 3h6v4.5l3 4.5v7a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2v-7l3-4.5V3Z" /><path d="M6.5 15h11" /><path d="M11 18h2" /></>),
  lupin: (<><path d="M12 21V11" /><path d="M12 11c0-2.5 1.5-4.5 4-5-.3 2.9-1.8 4.6-4 5Z" /><path d="M12 11c0-2.5-1.5-4.5-4-5 .3 2.9 1.8 4.6 4 5Z" /><circle cx="12" cy="6" r="2" /></>),
  molluscs: (<><path d="M12 20c-4.4 0-8-3.1-8-7s3.6-7 8-7 8 3.1 8 7-3.6 7-8 7Z" /><path d="M12 6c0 4.7 0 9.3 0 14" /><path d="M7 7.5c1.5 3.5 1.5 7.5 0 11M17 7.5c-1.5 3.5-1.5 7.5 0 11" /></>),
};

export default function AllergenIcon({ allergenKey, className = "w-4 h-4" }:
  { allergenKey: string; className?: string }) {
  const path = PATHS[allergenKey];
  if (!path) return null;
  const a = ALLERGEN_BY_KEY[allergenKey];
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.4}
      strokeLinecap="round" strokeLinejoin="round" className={className}
      role="img" aria-label={a?.label || allergenKey}>
      <title>{a?.label || allergenKey}</title>
      {path}
    </svg>
  );
}
