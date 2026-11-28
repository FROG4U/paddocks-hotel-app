"use client";

import { useCallback, useEffect, useState } from "react";

type Device = { endpoint: string; label: string; createdAt: string };
type State = "loading" | "unsupported" | "needs-install" | "off" | "on" | "denied" | "unconfigured";

function keyToBytes(base64: string): Uint8Array {
  const pad = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

function deviceName() {
  const ua = navigator.userAgent;
  if (/iPhone/.test(ua)) return "iPhone";
  if (/iPad/.test(ua)) return "iPad";
  if (/Android/.test(ua)) return "Android phone";
  if (/Macintosh/.test(ua)) return "Mac";
  if (/Windows/.test(ua)) return "Windows PC";
  return "This device";
}

/** On an iPhone, notifications only work once the site is on the Home Screen. */
function iosNeedsInstall() {
  const ua = navigator.userAgent;
  const isIos = /iPhone|iPad|iPod/.test(ua);
  const standalone =
    window.matchMedia("(display-mode: standalone)").matches ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true;
  return isIos && !standalone;
}

export default function PushSetup() {
  const [state, setState] = useState<State>("loading");
  const [devices, setDevices] = useState<Device[]>([]);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const [here, setHere] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
      setState(iosNeedsInstall() ? "needs-install" : "unsupported");
      return;
    }
    const res = await fetch("/api/admin/push").then((r) => r.json()).catch(() => null);
    if (!res) return setState("off");
    setDevices(res.devices || []);

    if (!res.publicKey) return setState("unconfigured");
    if (Notification.permission === "denied") return setState("denied");

    const reg = await navigator.serviceWorker.getRegistration();
    const sub = reg ? await reg.pushManager.getSubscription() : null;
    setHere(sub?.endpoint ?? null);
    const known = sub && (res.devices || []).some((d: Device) => d.endpoint === sub.endpoint);
    setState(known ? "on" : iosNeedsInstall() ? "needs-install" : "off");
  }, []);

  useEffect(() => { load(); }, [load]);

  async function enable() {
    setBusy(true);
    setNote("");
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setState(permission === "denied" ? "denied" : "off");
        return;
      }
      const reg = await navigator.serviceWorker.register("/sw.js");
      await navigator.serviceWorker.ready;
      const { publicKey } = await fetch("/api/admin/push").then((r) => r.json());
      if (!publicKey) { setState("unconfigured"); return; }

      let sub = await reg.pushManager.getSubscription();
      if (!sub) {
        sub = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: keyToBytes(publicKey) as unknown as BufferSource,
        });
      }
      await fetch("/api/admin/push", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ subscription: sub.toJSON(), label: deviceName() }),
      });
      setNote("Notifications are on for " + deviceName() + ".");
      await load();
    } catch {
      setNote("That did not work. Try again, or check notifications are allowed for this site.");
      setState("off");
    } finally {
      setBusy(false);
    }
  }

  async function disable(endpoint?: string) {
    setBusy(true);
    try {
      const target = endpoint || here;
      if (!endpoint) {
        const reg = await navigator.serviceWorker.getRegistration();
        const sub = reg ? await reg.pushManager.getSubscription() : null;
        if (sub) await sub.unsubscribe();
      }
      if (target) {
        await fetch("/api/admin/push", {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ endpoint: target }),
        });
      }
      setNote("Notifications turned off.");
      await load();
    } finally {
      setBusy(false);
    }
  }

  async function test() {
    setBusy(true);
    const r = await fetch("/api/admin/push", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ test: true }),
    });
    setNote(r.ok ? "Sent. It should appear in a second or two." : "Nothing to send to yet.");
    setBusy(false);
  }

  if (state === "loading") return null;

  const Shell = ({ children }: { children: React.ReactNode }) => (
    <section className="mb-7 rounded-xl border border-black/[0.08] bg-white p-5">
      <div className="flex items-start gap-3">
        <span className="mt-0.5 text-xl leading-none">{state === "on" ? "🔔" : "🔕"}</span>
        <div className="min-w-0 flex-1">{children}</div>
      </div>
    </section>
  );

  if (state === "unconfigured") {
    return (
      <Shell>
        <p className="font-display text-[17px] text-navy">Phone notifications</p>
        <p className="text-sm text-ink/60 mt-1">
          Not switched on for this site yet. Once it is, a new booking or enquiry will buzz your
          phone the moment it arrives.
        </p>
      </Shell>
    );
  }

  if (state === "unsupported") {
    return (
      <Shell>
        <p className="font-display text-[17px] text-navy">Phone notifications</p>
        <p className="text-sm text-ink/60 mt-1">
          This browser cannot show notifications. Open the admin panel in Safari on an iPhone, or
          Chrome on Android or a computer.
        </p>
      </Shell>
    );
  }

  if (state === "needs-install") {
    return (
      <Shell>
        <p className="font-display text-[17px] text-navy">Get bookings on your phone</p>
        <p className="text-sm text-ink/60 mt-1 leading-relaxed">
          On an iPhone or iPad, add this to your Home Screen first. Tap the{" "}
          <strong>Share</strong> button at the bottom of Safari, choose{" "}
          <strong>Add to Home Screen</strong>, then open The Paddocks from your Home Screen and turn
          notifications on here. It then behaves like any other app.
        </p>
      </Shell>
    );
  }

  if (state === "denied") {
    return (
      <Shell>
        <p className="font-display text-[17px] text-navy">Notifications are blocked</p>
        <p className="text-sm text-ink/60 mt-1">
          This device has been told not to show notifications from the site. Allow them in your
          browser or phone settings for paddockshotel.com, then come back here.
        </p>
      </Shell>
    );
  }

  return (
    <Shell>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-display text-[17px] text-navy">
            {state === "on" ? "Notifications are on" : "Get bookings on your phone"}
          </p>
          <p className="text-sm text-ink/60 mt-1 leading-relaxed">
            {state === "on"
              ? "A new booking or website enquiry will appear on your lock screen, like a text message."
              : "Turn this on and a new booking or website enquiry will appear on your lock screen, like a text message."}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {state === "on" ? (
            <>
              <button onClick={test} disabled={busy}
                className="text-sm font-semibold border border-navy/25 text-navy rounded-md px-4 py-2 hover:bg-navy/5 disabled:opacity-50">
                Send a test
              </button>
              <button onClick={() => disable()} disabled={busy}
                className="text-sm font-semibold border border-black/15 text-ink/70 rounded-md px-4 py-2 hover:bg-black/[0.03] disabled:opacity-50">
                Turn off here
              </button>
            </>
          ) : (
            <button onClick={enable} disabled={busy}
              className="bg-navy text-white font-semibold rounded-md px-5 py-2.5 text-sm hover:bg-navy/90 disabled:opacity-60">
              {busy ? "Just a moment…" : "Turn on notifications"}
            </button>
          )}
        </div>
      </div>

      {note && <p className="text-sm text-navy mt-3">{note}</p>}

      {devices.length > 0 && (
        <ul className="mt-3 pt-3 border-t border-black/10 space-y-1.5">
          {devices.map((d) => (
            <li key={d.endpoint} className="flex items-center gap-2 text-sm text-ink/65">
              <span>{d.label || "A device"}</span>
              {d.endpoint === here && <span className="text-xs text-ink/40">(this one)</span>}
              <button onClick={() => disable(d.endpoint)} disabled={busy}
                className="ml-auto text-xs text-red-700 hover:underline disabled:opacity-50">
                Remove
              </button>
            </li>
          ))}
        </ul>
      )}
    </Shell>
  );
}
