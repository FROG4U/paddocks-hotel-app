import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { createMenuAction, moveMenuAction } from "@/lib/menu-actions";
import { Card, ErrorBanner, SavedBanner } from "@/components/admin/fields";
import { Icon } from "@/components/admin/icons";

export const dynamic = "force-dynamic";

export default async function MenusPage({ searchParams }:
  { searchParams: Promise<{ saved?: string; error?: string; deleted?: string }> }) {
  const { saved, error, deleted } = await searchParams;
  const menus = await prisma.menu.findMany({
    orderBy: { order: "asc" },
    include: { sections: { include: { _count: { select: { items: true } } } } },
  });

  return (
    <div>
      <h1 className="font-display text-3xl text-navy mb-1">Food Menus</h1>
      <p className="text-ink/60 mb-6">
        Each menu is separate, so you can change the dinner menu without touching the drinks.
        Anything you save here is on the website straight away.
      </p>
      <SavedBanner show={saved === "1"} text="Saved." />
      <SavedBanner show={deleted === "1"} text="Menu deleted." />
      <ErrorBanner message={error} />

      {menus.length === 0 && (
        <p className="text-sm text-ink/50 bg-white rounded-xl border border-black/10 p-6 mb-6">
          No menus yet. Make your first one below.
        </p>
      )}

      <ul className="space-y-3 mb-8">
        {menus.map((m, i) => {
          const dishes = m.sections.reduce((n, s) => n + s._count.items, 0);
          return (
            <li key={m.id} className="bg-white rounded-xl border border-black/10 p-4 flex items-center gap-4">
              <span className="w-9 h-9 rounded-lg bg-cream/70 text-navy/70 flex items-center justify-center flex-none">
                <Icon.meals className="w-5 h-5" />
              </span>
              <div className="flex-1 min-w-0">
                <p className="font-medium text-navy">
                  {m.name}
                  {!m.active && <span className="ml-2 text-xs bg-black/5 text-ink/50 rounded px-1.5 py-0.5">Hidden</span>}
                  {m.active && !m.showInNav && <span className="ml-2 text-xs bg-black/5 text-ink/50 rounded px-1.5 py-0.5">Not in the menu bar</span>}
                </p>
                <p className="text-xs text-ink/50">
                  {m.sections.length} course{m.sections.length === 1 ? "" : "s"} · {dishes} dish{dishes === 1 ? "" : "es"} · /menus/{m.slug}
                </p>
              </div>
              <div className="flex items-center gap-1">
                <Move id={m.id} dir="up" disabled={i === 0} />
                <Move id={m.id} dir="down" disabled={i === menus.length - 1} />
              </div>
              <Link href={`/admin/menus/${m.id}`}
                className="text-sm font-semibold text-navy hover:underline whitespace-nowrap">Edit &rarr;</Link>
            </li>
          );
        })}
      </ul>

      <Card title="Add a menu">
        <form action={createMenuAction} className="flex flex-wrap gap-3 items-end">
          <label className="block text-sm flex-1 min-w-[220px]">
            <span className="block font-medium text-navy mb-1">Name</span>
            <input name="name" required placeholder="e.g. Dinner Menu, Sunday Lunch, Christmas Menu"
              className="border border-black/15 rounded-md px-3 py-2 w-full" />
          </label>
          <button className="bg-navy text-white font-semibold rounded-md px-5 py-2.5 hover:bg-navy/90">
            Create menu
          </button>
        </form>
      </Card>
    </div>
  );
}

function Move({ id, dir, disabled }: { id: string; dir: "up" | "down"; disabled: boolean }) {
  return (
    <form action={moveMenuAction}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="dir" value={dir} />
      <button disabled={disabled} aria-label={dir === "up" ? "Move up" : "Move down"}
        className="w-7 h-7 rounded border border-black/10 text-ink/50 hover:text-navy hover:border-navy/30 disabled:opacity-25 disabled:hover:text-ink/50 disabled:hover:border-black/10">
        {dir === "up" ? "↑" : "↓"}
      </button>
    </form>
  );
}
