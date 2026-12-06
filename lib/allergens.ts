/**
 * The fourteen allergens a UK kitchen must declare, plus the two diet marks
 * people look for first.
 *
 * Each one carries its own small drawing rather than a letter in a circle,
 * because a guest scanning a menu for "nuts" spots a shape far quicker than
 * they read a key. The key is still printed under every menu.
 */

export type Allergen = {
  key: string;
  label: string;
  short: string;   // for the key beneath a menu
  diet?: boolean;  // a choice, not a warning: shown in green
};

export const ALLERGENS: Allergen[] = [
  { key: "vegetarian", label: "Vegetarian", short: "Vegetarian", diet: true },
  { key: "vegan", label: "Vegan", short: "Vegan", diet: true },
  { key: "gluten", label: "Gluten", short: "Cereals containing gluten" },
  { key: "crustaceans", label: "Crustaceans", short: "Crustaceans" },
  { key: "eggs", label: "Eggs", short: "Eggs" },
  { key: "fish", label: "Fish", short: "Fish" },
  { key: "peanuts", label: "Peanuts", short: "Peanuts" },
  { key: "soya", label: "Soya", short: "Soya" },
  { key: "dairy", label: "Dairy", short: "Milk, yoghurt and cheese" },
  { key: "nuts", label: "Nuts", short: "Tree nuts" },
  { key: "celery", label: "Celery", short: "Celery" },
  { key: "mustard", label: "Mustard", short: "Mustard" },
  { key: "sesame", label: "Sesame", short: "Sesame seeds" },
  { key: "sulphites", label: "Sulphites", short: "Sulphur dioxide and sulphites" },
  { key: "lupin", label: "Lupin", short: "Lupin" },
  { key: "molluscs", label: "Molluscs", short: "Molluscs" },
];

export const ALLERGEN_BY_KEY: Record<string, Allergen> =
  Object.fromEntries(ALLERGENS.map((a) => [a.key, a]));

/** "dairy, nuts" -> the allergens themselves, in the order shown in the key. */
export function parseAllergens(csv: string): Allergen[] {
  const want = new Set(
    (csv || "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean),
  );
  return ALLERGENS.filter((a) => want.has(a.key));
}

export function allergenCsv(keys: string[]) {
  const valid = new Set(ALLERGENS.map((a) => a.key));
  return keys.map((k) => k.trim().toLowerCase()).filter((k) => valid.has(k)).join(",");
}

/** What the kitchen writes on a printed menu, mapped to our keys. */
export const IMPORT_ALIASES: Record<string, string> = {
  veg: "vegetarian", vegetarian: "vegetarian", v: "vegetarian",
  vegan: "vegan", ve: "vegan",
  egg: "eggs", eggs: "eggs",
  milk: "dairy", dairy: "dairy", cheese: "dairy", yoghurt: "dairy",
  nut: "nuts", nuts: "nuts", treenuts: "nuts",
  peanut: "peanuts", peanuts: "peanuts",
  gluten: "gluten", wheat: "gluten", cereals: "gluten",
  crustacean: "crustaceans", crustaceans: "crustaceans", shellfish: "crustaceans",
  fish: "fish", mustard: "mustard", soya: "soya", soy: "soya",
  celery: "celery", sesame: "sesame", sulphites: "sulphites", sulfites: "sulphites",
  lupin: "lupin", molluscs: "molluscs", mollusks: "molluscs",
};
