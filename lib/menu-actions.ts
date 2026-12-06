"use server";

import { redirect } from "next/navigation";
import { prisma } from "./prisma";
import { requirePerm } from "./auth";
import { allergenCsv } from "./allergens";

function str(fd: FormData, k: string) {
  return String(fd.get(k) ?? "");
}

function slugify(v: string) {
  return v.toLowerCase().trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

/** A slug nothing else is using, so two menus can share a name safely. */
async function freeSlug(wanted: string, ignoreId?: string) {
  const base = slugify(wanted) || "menu";
  for (let n = 0; n < 50; n++) {
    const slug = n === 0 ? base : `${base}-${n + 1}`;
    const clash = await prisma.menu.findFirst({ where: { slug, ...(ignoreId ? { id: { not: ignoreId } } : {}) } });
    if (!clash) return slug;
  }
  return `${base}-${Date.now()}`;
}

// ── Menus ──

export async function createMenuAction(fd: FormData) {
  await requirePerm("menus");
  const name = str(fd, "name").trim();
  if (!name) redirect("/admin/menus?error=" + encodeURIComponent("Give the menu a name."));

  const count = await prisma.menu.count();
  const menu = await prisma.menu.create({
    data: { name, slug: await freeSlug(name), order: count },
  });
  redirect(`/admin/menus/${menu.id}?saved=1`);
}

export async function saveMenuAction(fd: FormData) {
  await requirePerm("menus");
  const id = str(fd, "id");
  if (!id) redirect("/admin/menus");

  const name = str(fd, "name").trim();
  if (!name) redirect(`/admin/menus/${id}?error=` + encodeURIComponent("Give the menu a name."));

  const wanted = str(fd, "slug").trim() || name;
  await prisma.menu.update({
    where: { id },
    data: {
      name,
      slug: await freeSlug(wanted, id),
      intro: str(fd, "intro").trim(),
      footnote: str(fd, "footnote").trim(),
      active: fd.get("active") === "on",
      showInNav: fd.get("showInNav") === "on",
      metaTitle: str(fd, "metaTitle").trim(),
      metaDescription: str(fd, "metaDescription").trim(),
    },
  });
  redirect(`/admin/menus/${id}?saved=1`);
}

export async function deleteMenuAction(fd: FormData) {
  await requirePerm("menus");
  const id = str(fd, "id");
  if (id) await prisma.menu.delete({ where: { id } }).catch(() => {});
  redirect("/admin/menus?deleted=1");
}

export async function moveMenuAction(fd: FormData) {
  await requirePerm("menus");
  await reorder(prisma.menu, str(fd, "id"), str(fd, "dir"), {});
  redirect("/admin/menus");
}

// ── Sections ──

export async function addSectionAction(fd: FormData) {
  await requirePerm("menus");
  const menuId = str(fd, "menuId");
  const name = str(fd, "name").trim();
  if (!menuId) redirect("/admin/menus");
  if (!name) redirect(`/admin/menus/${menuId}?error=` + encodeURIComponent("Give the course a name."));

  const count = await prisma.menuSection.count({ where: { menuId } });
  await prisma.menuSection.create({ data: { menuId, name, order: count } });
  redirect(`/admin/menus/${menuId}?saved=1`);
}

export async function saveSectionAction(fd: FormData) {
  await requirePerm("menus");
  const id = str(fd, "id");
  const menuId = str(fd, "menuId");
  if (id) {
    await prisma.menuSection.update({
      where: { id },
      data: { name: str(fd, "name").trim(), note: str(fd, "note").trim() },
    });
  }
  redirect(`/admin/menus/${menuId}?saved=1`);
}

export async function deleteSectionAction(fd: FormData) {
  await requirePerm("menus");
  const id = str(fd, "id");
  const menuId = str(fd, "menuId");
  if (id) await prisma.menuSection.delete({ where: { id } }).catch(() => {});
  redirect(`/admin/menus/${menuId}?saved=1`);
}

export async function moveSectionAction(fd: FormData) {
  await requirePerm("menus");
  const menuId = str(fd, "menuId");
  const section = await prisma.menuSection.findUnique({ where: { id: str(fd, "id") } });
  if (section) await reorder(prisma.menuSection, section.id, str(fd, "dir"), { menuId: section.menuId });
  redirect(`/admin/menus/${menuId}`);
}

// ── Dishes ──

export async function saveItemAction(fd: FormData) {
  await requirePerm("menus");
  const id = str(fd, "id");
  const sectionId = str(fd, "sectionId");
  const menuId = str(fd, "menuId");
  const name = str(fd, "name").trim();
  if (!name) redirect(`/admin/menus/${menuId}?error=` + encodeURIComponent("Give the dish a name."));

  const data = {
    name,
    description: str(fd, "description").trim(),
    price: str(fd, "price").trim(),
    variants: str(fd, "variants").trim(),
    allergens: allergenCsv(fd.getAll("allergens").map(String)),
  };

  if (id) {
    await prisma.menuItem.update({ where: { id }, data });
  } else {
    const count = await prisma.menuItem.count({ where: { sectionId } });
    await prisma.menuItem.create({ data: { ...data, sectionId, order: count } });
  }
  redirect(`/admin/menus/${menuId}?saved=1`);
}

export async function deleteItemAction(fd: FormData) {
  await requirePerm("menus");
  const id = str(fd, "id");
  const menuId = str(fd, "menuId");
  if (id) await prisma.menuItem.delete({ where: { id } }).catch(() => {});
  redirect(`/admin/menus/${menuId}?saved=1`);
}

export async function moveItemAction(fd: FormData) {
  await requirePerm("menus");
  const menuId = str(fd, "menuId");
  const item = await prisma.menuItem.findUnique({ where: { id: str(fd, "id") } });
  if (item) await reorder(prisma.menuItem, item.id, str(fd, "dir"), { sectionId: item.sectionId });
  redirect(`/admin/menus/${menuId}`);
}

/**
 * Swap a row with its neighbour.
 *
 * Rows are renumbered from scratch first, because a list that has been added
 * to and deleted from over the years grows gaps and duplicate positions, and
 * swapping two equal numbers moves nothing.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function reorder(model: any, id: string, dir: string, where: Record<string, unknown>) {
  const rows = await model.findMany({ where, orderBy: { order: "asc" }, select: { id: true } });
  for (let i = 0; i < rows.length; i++) {
    await model.update({ where: { id: rows[i].id }, data: { order: i } });
  }
  const at = rows.findIndex((r: { id: string }) => r.id === id);
  const to = dir === "up" ? at - 1 : at + 1;
  if (at < 0 || to < 0 || to >= rows.length) return;
  await model.update({ where: { id: rows[at].id }, data: { order: to } });
  await model.update({ where: { id: rows[to].id }, data: { order: at } });
}
