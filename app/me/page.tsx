import { getCloudflareContext } from "@opennextjs/cloudflare";
import { requireStaffMe } from "@/lib/staff-auth";
import Link from "next/link";
import { all, first } from "@/lib/db";
import { staffBalances } from "@/lib/notify";
import { formatMoney } from "@/lib/money";
import { dayLabel } from "@/lib/dates";
import { markNotificationsReadAction, staffLogoutAction } from "@/app/staff-actions";
import { PushToggle } from "@/components/staff-portal";
import { Logo } from "@/components/auth-form";

export const metadata = { title: "My balance", manifest: "/manifest.webmanifest" };

type Entry = { id: string; type: "give" | "return"; amountMinor: number; currency: string; date: string; note: string };
type Note = { id: string; title: string; body: string; readAt: string | null; createdAt: string };

export default async function Me() {
  const me = await requireStaffMe();
  const { env } = await getCloudflareContext({ async: true });
  const [balances, entries, notes, kitchenAccess] = await Promise.all([
    staffBalances(me.id),
    all<Entry>(`SELECT id, type, amountMinor, currency, date, note FROM "StaffTransaction" WHERE staffId = ? ORDER BY date DESC, createdAt DESC LIMIT 200`, me.id),
    all<Note>(`SELECT id, title, body, readAt, createdAt FROM "StaffNotification" WHERE staffId = ? ORDER BY createdAt DESC LIMIT 20`, me.id),
    first(`SELECT 1 AS x FROM "StaffKitchen" WHERE staffId = ? LIMIT 1`, me.id),
  ]);
  const unread = notes.filter((n) => !n.readAt).length;
  const list = balances.length ? balances : [{ currency: me.defaultCurrency, given: 0, returned: 0 }];

  return (
    <div className="mx-auto min-h-dvh max-w-xl px-4 pb-16 pt-5">
      <header className="mb-6 flex items-center gap-3">
        <Logo size={34} />
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">{me.name}</p>
          <p className="truncate text-xs text-muted">{me.companyName} · {me.role}</p>
        </div>
        <form action={staffLogoutAction}><button className="btn-ghost px-3 py-2 text-xs">Sign out</button></form>
      </header>

      {list.map((b) => {
        const bal = b.given - b.returned;
        return (
          <section key={b.currency} className={`card mb-3 p-6 text-center ${bal > 0 ? "bg-gradient-to-b from-warn/10" : bal < 0 ? "bg-gradient-to-b from-pos/10" : ""}`}>
            <p className="text-sm font-medium text-muted">{bal > 0 ? "You owe the company" : bal < 0 ? "The company owes you" : "You are settled"}</p>
            <p className={`num mt-2 text-4xl font-bold tracking-tight ${bal > 0 ? "text-warn" : bal < 0 ? "text-pos" : ""}`}>{formatMoney(Math.abs(bal), b.currency)}</p>
            <div className="mt-5 grid grid-cols-2 gap-3 text-left">
              <div className="rounded-xl bg-surface-2 p-3"><p className="text-xs text-muted">Received from company</p><p className="num font-semibold">{formatMoney(b.given, b.currency)}</p></div>
              <div className="rounded-xl bg-surface-2 p-3"><p className="text-xs text-muted">Returned by you</p><p className="num font-semibold">{formatMoney(b.returned, b.currency)}</p></div>
            </div>
          </section>
        );
      })}

      {!!kitchenAccess && (
        <Link href="/me/supplies" className="card mb-3 flex items-center justify-between p-4 hover:bg-surface-2">
          <div><p className="font-semibold">Kitchen supplies</p><p className="text-xs text-muted">Log usage, waste and stock counts</p></div>
          <span className="text-xl text-muted">›</span>
        </Link>
      )}

      <div className="mb-6"><PushToggle vapidKey={(env as CloudflareEnv).VAPID_PUBLIC_KEY} /></div>

      {notes.length > 0 && (
        <section className="card mb-6 overflow-hidden">
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <h2 className="text-sm font-semibold">Notifications {unread > 0 && <span className="chip ml-1 bg-brand text-brand-ink">{unread} new</span>}</h2>
            {unread > 0 && <form action={markNotificationsReadAction}><button className="text-xs font-medium text-muted hover:text-ink">Mark all read</button></form>}
          </div>
          <ul className="divide-y divide-line">
            {notes.map((n) => (
              <li key={n.id} className={`px-4 py-3 ${n.readAt ? "" : "bg-brand/5"}`}>
                <p className="text-sm font-medium">{!n.readAt && <i className="mr-2 inline-block h-2 w-2 rounded-full bg-brand" />}{n.title}</p>
                <p className="text-xs text-muted">{n.body}</p>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="card overflow-hidden">
        <h2 className="border-b border-line px-4 py-3 text-sm font-semibold">History <span className="text-faint">({entries.length})</span></h2>
        {entries.length === 0 ? <p className="px-4 py-8 text-center text-sm text-muted">No entries yet.</p> : (
          <ul className="divide-y divide-line">
            {entries.map((e) => (
              <li key={e.id} className="flex items-center gap-3 px-4 py-3">
                <div className={`grid h-8 w-8 shrink-0 place-items-center rounded-full text-sm font-bold ${e.type === "give" ? "bg-warn/15 text-warn" : "bg-pos/15 text-pos"}`}>{e.type === "give" ? "↓" : "↑"}</div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{e.note || (e.type === "give" ? "Received from company" : "Returned to company")}</p>
                  <p className="text-xs text-muted">{dayLabel(e.date, true)}</p>
                </div>
                <p className={`num text-sm font-semibold ${e.type === "give" ? "text-warn" : "text-pos"}`}>{e.type === "give" ? "+" : "−"}{formatMoney(e.amountMinor, e.currency)}</p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
