"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";

// Shows instant feedback the moment an in-app link is tapped:
// a thin progress bar at the top, and the tapped nav item lights up right away.
const EVENT = "wallet:nav-start";

export function usePendingHref() {
  const path = usePathname();
  const search = useSearchParams();
  const [pending, setPending] = useState<string | null>(null);
  useEffect(() => {
    const on = (e: Event) => setPending((e as CustomEvent<string>).detail);
    window.addEventListener(EVENT, on);
    return () => window.removeEventListener(EVENT, on);
  }, []);
  useEffect(() => { setPending(null); }, [path, search]);
  useEffect(() => {
    if (!pending) return;
    const t = setTimeout(() => setPending(null), 12000); // never stay stuck
    return () => clearTimeout(t);
  }, [pending]);
  return pending;
}

export function NavProgress() {
  const pending = usePendingHref();
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a");
      if (!a || a.target === "_blank" || a.hasAttribute("download")) return;
      const url = new URL(a.href, location.href);
      if (url.origin !== location.origin) return;
      if (url.pathname + url.search === location.pathname + location.search) return;
      window.dispatchEvent(new CustomEvent(EVENT, { detail: url.pathname }));
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, []);
  useEffect(() => {
    const el = document.documentElement;
    if (pending) el.dataset.navPending = "1";
    else delete el.dataset.navPending;
  }, [pending]);
  if (!pending) return null;
  return (
    <div className="pointer-events-none fixed inset-x-0 top-0 z-50 h-0.5 overflow-hidden" role="progressbar" aria-label="Loading">
      <div className="nav-progress h-full bg-brand" />
    </div>
  );
}
