"use client";

import { useState } from "react";
import type { PermGroup } from "@/lib/perms";

/**
 * The tick boxes that decide what one person sees in the menu.
 *
 * Grouped the same way the menu is, with a "tick the lot" box on each group
 * so the owner does not have to click fourteen boxes to hand over bookings.
 */
export default function PermPicker({
  groups, selected, role, idPrefix,
}: {
  groups: PermGroup[];
  selected: string[];
  role: string;
  idPrefix: string;
}) {
  const [picked, setPicked] = useState<string[]>(selected);
  const [asOwner, setAsOwner] = useState(role === "owner");

  const toggle = (key: string) =>
    setPicked((p) => (p.includes(key) ? p.filter((k) => k !== key) : [...p, key]));

  const setGroup = (keys: string[], on: boolean) =>
    setPicked((p) => (on ? Array.from(new Set([...p, ...keys])) : p.filter((k) => !keys.includes(k))));

  return (
    <div className="space-y-4">
      <div className="rounded-lg border border-black/10 bg-cream/40 p-3.5">
        <label className="flex items-start gap-2.5 text-sm">
          <input type="checkbox" name="role" value="owner" checked={asOwner}
            onChange={(e) => setAsOwner(e.target.checked)}
            className="mt-0.5 w-4 h-4 accent-[var(--navy)]" />
          <span>
            <span className="font-medium text-navy">Make this person an owner</span>
            <span className="block text-xs text-ink/55 mt-0.5">
              Owners see every section, can invite and remove people, and can publish updates.
              Leave unticked to pick sections below.
            </span>
          </span>
        </label>
      </div>

      <div className={asOwner ? "opacity-40 pointer-events-none select-none" : ""}>
        {groups.map((g) => {
          const keys = g.items.map((i) => i.key);
          const all = keys.every((k) => picked.includes(k));
          const some = keys.some((k) => picked.includes(k));
          return (
            <div key={g.key} className="border-t border-black/10 py-4 first:border-t-0 first:pt-0">
              <label className="flex items-center gap-2.5">
                <input type="checkbox" checked={all}
                  ref={(el) => { if (el) el.indeterminate = some && !all; }}
                  onChange={(e) => setGroup(keys, e.target.checked)}
                  className="w-4 h-4 accent-[var(--navy)]" />
                <span className="text-sm font-semibold text-navy">{g.label}</span>
                <span className="text-xs text-ink/45">
                  {some ? `${keys.filter((k) => picked.includes(k)).length} of ${keys.length}` : "none"}
                </span>
              </label>
              <p className="text-xs text-ink/55 mt-1 ml-[26px]">{g.blurb}</p>

              <div className="mt-2.5 ml-[26px] grid gap-1.5 sm:grid-cols-2">
                {g.items.map((i) => (
                  <label key={i.key} className="flex items-center gap-2 text-sm text-ink/85">
                    <input type="checkbox" checked={picked.includes(i.key)}
                      onChange={() => toggle(i.key)}
                      className="w-4 h-4 accent-[var(--navy)]" />
                    {i.label}
                  </label>
                ))}
              </div>
            </div>
          );
        })}
      </div>

      {/* What actually gets posted, so unticking really does remove access. */}
      {(asOwner ? [] : picked).map((k) => (
        <input key={k} type="hidden" name="perms" value={k} />
      ))}
      <input type="hidden" name="pickerFor" value={idPrefix} />
    </div>
  );
}
