// The hotel's first two menus: dinner and the bar.
//
// Typed out from the printed dinner menu and the beverage board. It runs once
// and only once, and skips any menu the hotel already has, so nothing anybody
// edits afterwards is ever written over.

import fs from "node:fs";
import path from "node:path";

export const name = "003-menus";

export async function apply(prisma, log) {
  const file = path.join(process.cwd(), "scripts", "data-updates", "menus.json");
  if (!fs.existsSync(file)) { log("  ! menus.json is missing, nothing to load"); return; }
  const { menus } = JSON.parse(fs.readFileSync(file, "utf8"));

  for (const m of menus) {
    const existing = await prisma.menu.findFirst({ where: { slug: m.slug } });
    if (existing) { log(`  = ${m.name} is already here, left alone`); continue; }

    const menu = await prisma.menu.create({
      data: {
        name: m.name, slug: m.slug, order: m.order,
        intro: m.intro, footnote: m.footnote,
        metaTitle: m.metaTitle, metaDescription: m.metaDescription,
        active: true, showInNav: true,
      },
    });

    let dishes = 0;
    for (const [si, sec] of m.sections.entries()) {
      const section = await prisma.menuSection.create({
        data: { menuId: menu.id, name: sec.name, note: sec.note || "", order: si },
      });
      for (const [ii, it] of sec.items.entries()) {
        await prisma.menuItem.create({
          data: {
            sectionId: section.id, name: it.name, description: it.description || "",
            price: it.price || "", variants: it.variants || "",
            allergens: it.allergens || "", order: ii,
          },
        });
        dishes++;
      }
    }
    log(`  + ${m.name}: ${m.sections.length} course(s), ${dishes} item(s), at /menus/${m.slug}`);
  }
}
