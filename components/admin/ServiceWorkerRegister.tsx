"use client";

import { useEffect } from "react";

/** Registers the service worker so the panel can be installed and can buzz. */
export default function ServiceWorkerRegister() {
  useEffect(() => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }
  }, []);
  return null;
}
