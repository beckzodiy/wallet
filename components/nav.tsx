"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, useRef } from "react";
import { NavProgress, usePendingHref } from "./nav-progress";
import { switchCompanyAction } from "@/app/actions";
import { Logo } from "./auth-form";

const I = {
  dashboard: "M3 13h8V3H3zM13 21h8V11h-8zM3 21h8v-6H3zM13 3v6h8V3z",
  transactions: "M7 7h13M17 3l4 4-4 4M17 17H4M7 21l-4-4 4-4",
  accounts: "M3 10h18M5 6h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2zM7 15h3",
  categories: "M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8zM7.5 7.5h.01",
  supplies: "M20 7 12 3 4 7v10l8 4 8-4zM4 7l8 4 8-4M12 11v10",
  staff: "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8",
  settings: "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z",
};

export const NAV = [
  { href: "/dashboard", label: "Dashboard", icon: I.dashboard },
  { href: "/transactions", label: "Transactions", icon: I.transactions },
  { href: "/accounts", label: "Accounts", icon: I.accounts },
  { href: "/staff", label: "Staff", icon: I.staff },
  { href: "/supplies", label: "Supplies", icon: I.supplies },
  { href: "/categories", label: "Categories", icon: I.categories },
  { href: "/settings", label: "Settings", icon: I.settings },
];

export function Icon({ d, size = 18 }: { d: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={d} />
    </svg>
  );
}

const active = (path: string, href: string) => path === href || path.startsWith(href + "/");

// The tapped item lights up at once, before the next page has loaded.
function useCurrentPath() {
  const path = usePathname();
  const pending = usePendingHref();
  return pending ?? path;
}

function NavLinks({ variant }: { variant: "side" | "bottom" }) {
  const path = useCurrentPath();
  if (variant === "side") {
    return (
      <>
        {NAV.map((n) => (
          <Link
            key={n.href} href={n.href}
            className={`press flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium ${
              active(path, n.href) ? "bg-brand/12 text-ink" : "text-muted hover:bg-surface-2 hover:text-ink"}`}
          >
            <span className={active(path, n.href) ? "text-brand" : ""}><Icon d={n.icon} /></span>
            {n.label}
          </Link>
        ))}
      </>
    );
  }
  const items = ["/dashboard", "/transactions", "/supplies", "/staff", "/settings"].map((h) => NAV.find((n) => n.href === h)!);
  return (
    <>
      {items.map((n) => (
        <Link key={n.href} href={n.href} className={`press flex flex-col items-center gap-1 py-2.5 text-[11px] font-medium ${active(path, n.href) ? "text-brand" : "text-muted"}`}>
          <Icon d={n.icon} size={20} />
          {n.label}
        </Link>
      ))}
    </>
  );
}


export function Sidebar({ user, company, companies }: { user: { name: string; email: string }; company: { id: string; name: string }; companies: { id: string; name: string; defaultCurrency: string }[] }) {
  const formRef = useRef<HTMLFormElement>(null);
  return (
    <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col border-r border-line bg-surface px-3 py-5 md:flex">
      <div className="flex items-center gap-2.5 px-2">
        <Logo size={34} />
        <span className="text-lg font-bold tracking-tight">Wallet</span>
      </div>

      <form ref={formRef} action={switchCompanyAction} className="mt-6 px-1">
        <label className="label px-1">Workspace</label>
        <select
          name="companyId" defaultValue={company.id} key={company.id}
          className="input py-2 font-medium"
          onChange={(e) => {
            if (e.target.value === "__new") { window.location.href = "/onboarding"; return; }
            formRef.current?.requestSubmit();
          }}
        >
          {companies.map((c) => <option key={c.id} value={c.id}>{c.name} · {c.defaultCurrency}</option>)}
          <option value="__new">+ New workspace…</option>
        </select>
      </form>

      <nav className="mt-6 flex flex-1 flex-col gap-0.5">
        <Suspense fallback={null}><NavLinks variant="side" /></Suspense>
      </nav>

      <div className="mt-4 flex items-center gap-3 rounded-xl border border-line p-3">
        <div className="grid h-9 w-9 place-items-center rounded-full bg-surface-2 text-sm font-semibold">{user.name.charAt(0).toUpperCase()}</div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium">{user.name}</p>
          <p className="truncate text-xs text-faint">{user.email}</p>
        </div>
        <form action="/api/logout" method="post">
          <button className="rounded-lg p-1.5 text-muted hover:bg-surface-2 hover:text-ink" title="Sign out" aria-label="Sign out">
            <Icon d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9" />
          </button>
        </form>
      </div>
    </aside>
  );
}

export function MobileNav({ companyName }: { companyName: string }) {
  return (
    <>
      <Suspense fallback={null}><NavProgress /></Suspense>
      <header className="sticky top-0 z-20 flex items-center gap-2.5 border-b border-line bg-bg/85 px-4 py-3 backdrop-blur md:hidden">
        <Logo size={28} />
        <Link href="/settings" className="min-w-0 truncate text-sm font-semibold">{companyName}</Link>
      </header>
      <nav className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-5 border-t border-line bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden">
        <Suspense fallback={null}><NavLinks variant="bottom" /></Suspense>
      </nav>
    </>
  );
}
