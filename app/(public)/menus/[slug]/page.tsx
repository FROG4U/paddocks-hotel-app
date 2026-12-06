import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import Hero from "@/components/Hero";
import AllergenIcon from "@/components/AllergenIcon";
import { prisma } from "@/lib/prisma";
import { getSettings } from "@/lib/data";
import { ALLERGENS, parseAllergens } from "@/lib/allergens";
import { breadcrumbJsonLd, JsonLd, pageMetadata } from "@/lib/seo";

export const dynamic = "force-dynamic";

async function getMenu(slug: string) {
  return prisma.menu.findFirst({
    where: { slug, active: true },
    include: {
      sections: {
        orderBy: { order: "asc" },
        include: { items: { orderBy: { order: "asc" } } },
      },
    },
  });
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const [menu, s] = await Promise.all([getMenu(slug), getSettings()]);
  if (!menu) return {};
  return pageMetadata({
    settings: s,
    title: menu.metaTitle || `${menu.name} - ${s.siteName}`,
    description:
      menu.metaDescription ||
      menu.intro ||
      `The ${menu.name.toLowerCase()} at ${s.siteName}, Symonds Yat West, near Ross-on-Wye.`,
    path: `/menus/${menu.slug}`,
  });
}

export default async function MenuPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const [menu, s, others] = await Promise.all([
    getMenu(slug),
    getSettings(),
    prisma.menu.findMany({ where: { active: true }, orderBy: { order: "asc" }, select: { name: true, slug: true } }),
  ]);
  if (!menu) notFound();

  // Only put the allergens this menu actually uses in the key beneath it.
  const used = new Set<string>();
  for (const sec of menu.sections) for (const it of sec.items) {
    for (const a of parseAllergens(it.allergens)) used.add(a.key);
  }
  const key = ALLERGENS.filter((a) => used.has(a.key));

  return (
    <>
      <JsonLd data={breadcrumbJsonLd(s, [
        { name: "Menus", path: "/menus" },
        { name: menu.name, path: `/menus/${menu.slug}` },
      ])} />
      <Hero eyebrow="Food & Drink" title={menu.name} subtitle={menu.intro} />

      <section className="bg-cream/40">
        <div className="mx-auto max-w-3xl px-6 py-14 sm:py-20">

          {others.length > 1 && (
            <nav className="flex flex-wrap justify-center gap-2 mb-12">
              {others.map((o) => (
                <Link key={o.slug} href={`/menus/${o.slug}`}
                  className={`text-xs uppercase tracking-[0.12em] px-4 py-2 rounded-full border transition ${
                    o.slug === menu.slug
                      ? "bg-navy text-white border-navy"
                      : "border-navy/20 text-navy/70 hover:border-navy hover:text-navy"}`}>
                  {o.name}
                </Link>
              ))}
            </nav>
          )}

          {menu.sections.map((sec) => (
            <section key={sec.id} className="mb-12 last:mb-0">
              <div className="flex items-baseline gap-4 mb-1">
                <h2 className="font-display text-2xl sm:text-[26px] text-navy uppercase tracking-wide whitespace-nowrap">
                  {sec.name}
                </h2>
                <span className="flex-1 border-t border-gold/40" />
              </div>
              {sec.note && <p className="text-sm text-ink/50 italic mb-4">{sec.note}</p>}

              <ul className="mt-5 space-y-5">
                {sec.items.map((it) => {
                  const allergens = parseAllergens(it.allergens);
                  return (
                    <li key={it.id}>
                      <div className="flex items-baseline gap-3">
                        <h3 className="font-semibold text-navy leading-snug">
                          {it.name}
                          {it.variants && (
                            <span className="font-normal text-ink/50 text-sm"> ({it.variants})</span>
                          )}
                        </h3>
                        <span className="flex-1 border-b border-dotted border-ink/20 translate-y-[-3px]" />
                        {it.price && (
                          <span className="font-display text-navy whitespace-nowrap">{it.price}</span>
                        )}
                      </div>
                      {it.description && (
                        <p className="text-sm text-ink/60 leading-relaxed mt-1 pr-16">{it.description}</p>
                      )}
                      {allergens.length > 0 && (
                        <p className="flex flex-wrap items-center gap-1.5 mt-2">
                          {allergens.map((a) => (
                            <span key={a.key}
                              className={`inline-flex items-center gap-1.5 rounded-full border pl-1.5 pr-2.5 py-1
                                text-[11px] font-semibold uppercase tracking-wide ${
                                a.diet
                                  ? "bg-green-50 border-green-300 text-green-800"
                                  : "bg-amber-50 border-amber-300 text-amber-900"}`}>
                              <AllergenIcon allergenKey={a.key} className="w-[17px] h-[17px]" />
                              {a.label}
                            </span>
                          ))}
                        </p>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}

          {key.length > 0 && (
            <div className="mt-14 border-t border-black/10 pt-6">
              <p className="text-[11px] uppercase tracking-[0.14em] text-ink/40 mb-3">What the marks mean</p>
              <ul className="flex flex-wrap gap-x-6 gap-y-2">
                {key.map((a) => (
                  <li key={a.key} className="inline-flex items-center gap-2 text-xs text-ink/70">
                    <span className={`inline-flex items-center justify-center w-7 h-7 rounded-full border ${
                      a.diet
                        ? "bg-green-50 border-green-300 text-green-800"
                        : "bg-amber-50 border-amber-300 text-amber-900"}`}>
                      <AllergenIcon allergenKey={a.key} className="w-[17px] h-[17px]" />
                    </span>
                    {a.short}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {menu.footnote && (
            <p className="mt-8 text-sm text-ink/60 leading-relaxed bg-white border border-gold/30 rounded-lg px-5 py-4 whitespace-pre-line">
              {menu.footnote}
            </p>
          )}

          <p className="mt-10 text-center text-sm text-ink/50">
            To book a table please call{" "}
            <a href={`tel:${s.phone.replace(/\s/g, "")}`} className="underline text-navy">{s.phone}</a>.
          </p>
        </div>
      </section>
    </>
  );
}
