"use client";

import { useState } from "react";

type Unit = { id: string; name: string };
export type RoomGroup = { roomName: string; units: Unit[] };

/**
 * Picks which rooms a block covers.
 *
 * A dropdown made closing the hotel a twenty-six step job, so this is a tick
 * list with an "every room" tick at the top and one per room type. The count
 * sits on the button, because ticking everything and then blocking the wrong
 * month is an expensive mistake and the owner should see the size of what they
 * are about to do before they press it.
 */
export default function BlockRoomPicker({ groups }: { groups: RoomGroup[] }) {
  const everyId = groups.flatMap((g) => g.units.map((u) => u.id));
  const [picked, setPicked] = useState<string[]>([]);

  const has = (id: string) => picked.includes(id);
  const setMany = (ids: string[], on: boolean) =>
    setPicked((p) => (on ? [...new Set([...p, ...ids])] : p.filter((x) => !ids.includes(x))));

  const allOn = everyId.length > 0 && everyId.every(has);

  const box = "w-4 h-4 accent-[var(--navy)] flex-none";

  return (
    <div>
      <p className="text-sm font-medium text-navy mb-2">Which rooms</p>

      <label className="flex items-center gap-2 text-sm font-medium text-navy border border-black/15 rounded-md px-3 py-2 bg-cream/50 cursor-pointer">
        <input type="checkbox" className={box} checked={allOn}
          onChange={(e) => setMany(everyId, e.target.checked)} />
        <span>Every room ({everyId.length})</span>
      </label>

      <div className="mt-3 space-y-3 max-h-72 overflow-y-auto pr-1">
        {groups.map((g) => {
          const ids = g.units.map((u) => u.id);
          const on = ids.every(has);
          return (
            <div key={g.roomName} className="border border-black/10 rounded-md px-3 py-2">
              <label className="flex items-center gap-2 text-sm text-navy font-medium cursor-pointer">
                <input type="checkbox" className={box} checked={on}
                  onChange={(e) => setMany(ids, e.target.checked)} />
                <span>{g.roomName} <span className="text-ink/50 font-normal">({ids.length})</span></span>
              </label>
              <div className="flex flex-wrap gap-x-4 gap-y-1 mt-1.5 pl-6">
                {g.units.map((u) => (
                  <label key={u.id} className="flex items-center gap-1.5 text-sm text-ink/70 cursor-pointer">
                    <input type="checkbox" name="unitIds" value={u.id} className={box}
                      checked={has(u.id)}
                      onChange={(e) => setMany([u.id], e.target.checked)} />
                    <span>{u.name}</span>
                  </label>
                ))}
              </div>
            </div>
          );
        })}
      </div>

      <p className="text-xs text-ink/50 mt-2">
        Blocking stops new bookings coming in. Guests already booked in keep their rooms.
      </p>

      <button disabled={picked.length === 0}
        className="mt-3 bg-navy text-white font-semibold rounded-md px-5 py-2.5 hover:bg-navy/90 disabled:opacity-40 disabled:cursor-not-allowed">
        {picked.length === 0 ? "Block" : `Block ${picked.length} room${picked.length === 1 ? "" : "s"}`}
      </button>
    </div>
  );
}
