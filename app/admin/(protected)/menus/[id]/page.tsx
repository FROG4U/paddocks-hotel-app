import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import {
  addSectionAction, deleteItemAction, deleteMenuAction, deleteSectionAction,
  moveItemAction, moveSectionAction, saveItemAction, saveMenuAction, saveSectionAction,
} from "@/lib/menu-actions";
import { Card, ErrorBanner, SavedBanner, Text, TextArea, Toggle } from "@/components/admin/fields";
import { ALLERGENS, parseAllergens } from "@/lib/allergens";
import AllergenIcon from "@/components/AllergenIcon";

export const dynamic = "force-dynamic";

const input = "border border-black/15 rounded-md px-3 py-2 w-full bg-white";

export default async function MenuEditor({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ saved?: string; error?: string }>;
}) {
  const [{ id }, { saved, error }] = await Promise.all([params, searchParams]);
  const menu = await prisma.menu.findUnique({
    where: { id },
    include: { sections: { orderBy: { order: "asc" }, include: { items: { orderBy: { order: "asc" } } } } },
  });
  if (!menu) notFound();

  return (
    <div>
      <Link href="/admin/menus" className="text-sm text-ink/50 hover:text-navy">&larr; All menus</Link>
      <div className="flex flex-wrap items-center justify-between gap-3 mt-2 mb-6">
        <h1 className="font-display text-[26px] sm:text-3xl text-navy">{menu.name}</h1>
        <a href={`/menus/${menu.slug}`} target="_blank" rel="noopener"
          className="text-sm text-navy underline underline-offset-2">See it on the website</a>
      </div>
      <SavedBanner show={saved === "1"} text="Saved. The website is showing it now." />
      <ErrorBanner message={error} />

      <form action={saveMenuAction}>
        <input type="hidden" name="id" value={menu.id} />
        <Card title="About this menu">
          <Text label="Name" name="name" defaultValue={menu.name} required />
          <Text label="Web address" name="slug" defaultValue={menu.slug}
            hint={`The menu lives at /menus/${menu.slug}. Changing this breaks any link already shared.`} />
          <Text label="A line under the heading" name="intro" defaultValue={menu.intro}
            placeholder="e.g. Served from 6pm to 9.30pm, Tuesday to Sunday" />
          <TextArea label="Small print at the foot of the menu" name="footnote" defaultValue={menu.footnote} rows={3} />
          <Toggle label="Show this menu on the website" name="active" defaultChecked={menu.active} />
          <Toggle label="List it in the menu bar at the top of the site" name="showInNav" defaultChecked={menu.showInNav} />
          <button className="bg-navy text-white font-semibold rounded-md px-5 py-2.5 hover:bg-navy/90">Save</button>
        </Card>
      </form>

      {menu.sections.map((sec, si) => (
        <Card key={sec.id} title={undefined}>
          <div className="flex flex-wrap items-end gap-3 -mt-1">
            <form action={saveSectionAction} className="flex flex-wrap items-end gap-3 flex-1 min-w-[260px]">
              <input type="hidden" name="id" value={sec.id} />
              <input type="hidden" name="menuId" value={menu.id} />
              <label className="block text-sm">
                <span className="block font-medium text-navy mb-1">Course</span>
                <input name="name" defaultValue={sec.name} className={input} />
              </label>
              <label className="block text-sm flex-1 min-w-[160px]">
                <span className="block font-medium text-navy mb-1">Note (optional)</span>
                <input name="note" defaultValue={sec.note} placeholder="e.g. served 9am to 2pm" className={input} />
              </label>
              <button className="border border-navy text-navy text-sm font-semibold rounded-md px-4 py-2 hover:bg-navy hover:text-white">
                Save course
              </button>
            </form>
            <div className="flex items-center gap-1">
              <MoveBtn action={moveSectionAction} id={sec.id} menuId={menu.id} dir="up" disabled={si === 0} />
              <MoveBtn action={moveSectionAction} id={sec.id} menuId={menu.id} dir="down" disabled={si === menu.sections.length - 1} />
              <form action={deleteSectionAction}>
                <input type="hidden" name="id" value={sec.id} />
                <input type="hidden" name="menuId" value={menu.id} />
                <button className="text-xs text-accent hover:underline ml-2">Delete course</button>
              </form>
            </div>
          </div>

          <ul className="divide-y divide-black/5 border-t border-black/5 mt-3">
            {sec.items.map((it, ii) => (
              <li key={it.id}>
                <details>
                  <summary className="flex items-center gap-3 py-2.5 cursor-pointer hover:bg-cream/50 list-none px-1">
                    <span className="flex-1 min-w-0">
                      <span className="text-sm text-navy font-medium">{it.name}</span>
                      {it.description && <span className="block text-xs text-ink/45 truncate">{it.description}</span>}
                    </span>
                    <span className="flex gap-1 flex-none text-ink/40">
                      {parseAllergens(it.allergens).map((a) => (
                        <AllergenIcon key={a.key} allergenKey={a.key} className="w-[15px] h-[15px]" />
                      ))}
                    </span>
                    <span className="text-sm text-ink/60 w-16 text-right flex-none">{it.price}</span>
                  </summary>
                  <ItemForm item={it} sectionId={sec.id} menuId={menu.id} position={ii} total={sec.items.length} />
                </details>
              </li>
            ))}
          </ul>

          <details className="mt-2">
            <summary className="text-sm text-navy font-medium cursor-pointer hover:underline list-none">
              + Add a dish to {sec.name}
            </summary>
            <ItemForm item={null} sectionId={sec.id} menuId={menu.id} />
          </details>
        </Card>
      ))}

      <Card title="Add a course">
        <form action={addSectionAction} className="flex flex-wrap gap-3 items-end">
          <input type="hidden" name="menuId" value={menu.id} />
          <label className="block text-sm flex-1 min-w-[220px]">
            <span className="block font-medium text-navy mb-1">Name</span>
            <input name="name" required placeholder="e.g. Starters, Mains, Desserts, Red Wine" className={input} />
          </label>
          <button className="bg-navy text-white font-semibold rounded-md px-5 py-2.5 hover:bg-navy/90">Add course</button>
        </form>
      </Card>

      <Card title="Delete this menu">
        <form action={deleteMenuAction}>
          <input type="hidden" name="id" value={menu.id} />
          <p className="text-sm text-ink/60 -mt-2">
            Removes the menu and everything on it. If you only want it off the website for now,
            untick &ldquo;Show this menu&rdquo; above instead.
          </p>
          <button className="border border-accent text-accent font-semibold rounded-md px-5 py-2.5 hover:bg-accent hover:text-white">
            Delete {menu.name}
          </button>
        </form>
      </Card>
    </div>
  );
}

function ItemForm({ item, sectionId, menuId, position, total }: {
  item: { id: string; name: string; description: string; price: string; variants: string; allergens: string } | null;
  sectionId: string; menuId: string; position?: number; total?: number;
}) {
  const on = new Set(parseAllergens(item?.allergens ?? "").map((a) => a.key));
  return (
    // Forms cannot sit inside one another, so saving, moving and deleting are
    // three forms side by side rather than one with extra buttons.
    <div className="px-1 pb-4 pt-1 bg-cream/30 rounded-md">
      <form action={saveItemAction} className="space-y-3">
        {item && <input type="hidden" name="id" value={item.id} />}
        <input type="hidden" name="sectionId" value={sectionId} />
        <input type="hidden" name="menuId" value={menuId} />

        <div className="grid gap-3 sm:grid-cols-[1fr_140px]">
          <label className="block text-sm">
            <span className="block font-medium text-navy mb-1">Dish</span>
            <input name="name" defaultValue={item?.name} required className={input} />
          </label>
          <label className="block text-sm">
            <span className="block font-medium text-navy mb-1">Price</span>
            <input name="price" defaultValue={item?.price} placeholder="£7.00" className={input} />
            <span className="block text-[11px] text-ink/45 mt-1">Type it how it should read.</span>
          </label>
        </div>

        <label className="block text-sm">
          <span className="block font-medium text-navy mb-1">Description</span>
          <textarea name="description" defaultValue={item?.description} rows={2} className={input} />
        </label>

        <label className="block text-sm">
          <span className="block font-medium text-navy mb-1">Choices (optional)</span>
          <input name="variants" defaultValue={item?.variants} placeholder="Chicken | Lamb" className={input} />
          <span className="block text-[11px] text-ink/45 mt-1">
            For a dish offered two ways. Shown in brackets after the name.
          </span>
        </label>

        <fieldset>
          <legend className="block text-sm font-medium text-navy mb-1.5">Allergens and diet</legend>
          <div className="flex flex-wrap gap-x-4 gap-y-1.5">
            {ALLERGENS.map((a) => (
              <label key={a.key} className={`inline-flex items-center gap-1.5 text-xs cursor-pointer ${
                a.diet ? "text-green-700" : "text-ink/70"}`}>
                <input type="checkbox" name="allergens" value={a.key} defaultChecked={on.has(a.key)}
                  className="w-3.5 h-3.5 accent-[var(--navy)]" />
                <AllergenIcon allergenKey={a.key} className="w-4 h-4" />
                {a.label}
              </label>
            ))}
          </div>
        </fieldset>

        <button className="bg-navy text-white text-sm font-semibold rounded-md px-4 py-2 hover:bg-navy/90">
          {item ? "Save dish" : "Add dish"}
        </button>
      </form>

      {item && (
        <div className="flex items-center gap-2 pt-3 mt-3 border-t border-black/5">
          <MoveBtn action={moveItemAction} id={item.id} menuId={menuId} dir="up" disabled={position === 0} />
          <MoveBtn action={moveItemAction} id={item.id} menuId={menuId} dir="down" disabled={position === (total ?? 1) - 1} />
          <form action={deleteItemAction} className="ml-auto">
            <input type="hidden" name="id" value={item.id} />
            <input type="hidden" name="menuId" value={menuId} />
            <button className="text-xs text-accent hover:underline">Delete dish</button>
          </form>
        </div>
      )}
    </div>
  );
}

/** A move button that is its own little form, so it can sit beside others. */
function MoveBtn({ action, id, menuId, dir, disabled }: {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  action: any; id: string; menuId: string; dir: "up" | "down"; disabled?: boolean;
}) {
  return (
    <form action={action}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="menuId" value={menuId} />
      <input type="hidden" name="dir" value={dir} />
      <button disabled={disabled} aria-label={dir === "up" ? "Move up" : "Move down"}
        className="w-7 h-7 rounded border border-black/10 text-ink/50 hover:text-navy hover:border-navy/30 disabled:opacity-25">
        {dir === "up" ? "\u2191" : "\u2193"}
      </button>
    </form>
  );
}
